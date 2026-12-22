#!/usr/bin/env python3
"""Servidor local de teste do Holograma Naves.

Uso (na pasta do projeto):   python servidor.py            (porta 8080)
                             python servidor.py 8090       (outra porta)

- Tipos MIME corretos (.js/.mjs/.wasm/.webmanifest/.onnx): o Windows às vezes serve .js como
  text/plain, e aí os módulos do app não carregam com o servidor padrão do Python.
- Suporte a Range (vídeos tocam antes de entrar no cache offline).
- Escuta em todas as interfaces e mostra o endereço para abrir no celular na mesma rede Wi-Fi.
"""
import http.server, os, re, socket, sys

TIPOS = {'.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm',
         '.webmanifest': 'application/manifest+json', '.json': 'application/json',
         '.onnx': 'application/octet-stream', '.gz': 'application/gzip', '.mp4': 'video/mp4'}


class Handler(http.server.SimpleHTTPRequestHandler):
    def guess_type(self, path):
        return TIPOS.get(os.path.splitext(path)[1].lower()) or super().guess_type(path)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        self.send_header('Accept-Ranges', 'bytes')
        super().end_headers()

    def send_head(self):
        rng = self.headers.get('Range')
        path = self.translate_path(self.path)
        if not rng or not os.path.isfile(path):
            return super().send_head()
        m = re.match(r'bytes=(\d*)-(\d*)$', rng.strip())
        size = os.path.getsize(path)
        if not m or (m.group(1) == '' and m.group(2) == ''):
            return super().send_head()
        if m.group(1) == '':
            ini, fim = max(0, size - int(m.group(2))), size - 1
        else:
            ini = int(m.group(1)); fim = min(int(m.group(2)), size - 1) if m.group(2) else size - 1
        if ini >= size or ini > fim:
            self.send_response(416); self.send_header('Content-Range', f'bytes */{size}'); self.end_headers()
            return None
        f = open(path, 'rb'); f.seek(ini)
        self.send_response(206)
        self.send_header('Content-Type', self.guess_type(path))
        self.send_header('Content-Range', f'bytes {ini}-{fim}/{size}')
        self.send_header('Content-Length', str(fim - ini + 1))
        self.end_headers()
        self._restante = fim - ini + 1
        return f

    def copyfile(self, source, outputfile):
        restante = getattr(self, '_restante', None)
        if restante is None:
            return super().copyfile(source, outputfile)
        while restante > 0:
            bloco = source.read(min(1 << 20, restante))
            if not bloco:
                break
            outputfile.write(bloco); restante -= len(bloco)
        self._restante = None

    def log_message(self, fmt, *args):
        pass


class Servidor(http.server.ThreadingHTTPServer):
    # O navegador pede dezenas de arquivos ao mesmo tempo. Com a fila padrão (5), o Windows recusava parte
    # dos pedidos e o app não abria (parava antes da tela dos modos).
    request_queue_size = 128


def ip_local():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.connect(('10.255.255.255', 1)); ip = s.getsockname()[0]; s.close()
        return ip
    except OSError:
        return '127.0.0.1'


if __name__ == '__main__':
    porta = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    print(f'Holograma Naves no ar:\n  neste PC:  http://localhost:{porta}\n  celular:   http://{ip_local()}:{porta}  (veja COMO_TESTAR.md)\nCtrl+C para parar.')
    Servidor(('0.0.0.0', porta), Handler).serve_forever()
