#!/usr/bin/env python3
"""Локальный сервер игры с отключением кэширования (важно при разработке)."""
import functools
import http.server

PORT = 8000


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()


if __name__ == '__main__':
    handler = functools.partial(NoCacheHandler, directory='.')
    with http.server.ThreadingHTTPServer(('0.0.0.0', PORT), handler) as httpd:
        print(f'APEX DRIVE: http://0.0.0.0:{PORT}/', flush=True)
        httpd.serve_forever()
