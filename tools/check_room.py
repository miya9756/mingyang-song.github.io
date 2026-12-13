#!/usr/bin/env python3
"""Check the illustration page, its local assets and the Blender relief offline."""
import gzip
from html.parser import HTMLParser
from pathlib import Path
import struct

ROOM = Path(__file__).resolve().parents[1] / 'misc/museum/room'


class Illustration(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = set()
        self.paintings = set()
        self.canvases = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if 'id' in attrs:
            assert attrs['id'] not in self.ids, attrs['id']
            self.ids.add(attrs['id'])
        if tag == 'canvas':
            self.canvases.append(attrs['id'])
        if tag in ('img', 'script') and 'src' in attrs:
            assert (ROOM / attrs['src']).is_file(), attrs['src']
        if attrs.get('id') == 'poster':
            assert 'hidden' not in attrs and attrs.get('alt')
            assert attrs['src'] == 'lamplight.webp'
        if 'data-work' in attrs:
            assert (ROOM / attrs['href']).is_file(), attrs['href']
            self.paintings.add(attrs['data-work'])


def check_page():
    page = Illustration()
    source = (ROOM / 'index.html').read_text(encoding='utf-8')
    page.feed(source)
    page.close()
    assert page.canvases == ['gl']
    assert {'poster', 'pause', 'relight', 'lift', 'reset', 'expand', 'print-view'} <= page.ids
    assert '3D salon' not in source and 'walk-toggle' not in page.ids
    assert page.paintings == {'snow', 'storm', 'ridge', 'wisteria', 'grossmunster'}
    for module in ('lamplight.js', 'lighting.js', 'vendor/three.webgpu.min.js', 'vendor/three.core.min.js'):
        assert (ROOM / module).is_file(), module
    print(f'Illustration, still image and {len(page.paintings)} paintings OK')


def check_relief():
    data = (ROOM / 'lamplight.bin').read_bytes()
    if data.startswith(b'\x1f\x8b'):
        data = gzip.decompress(data)
    n, m = struct.unpack_from('<II', data)
    assert n > 0 and m > 0 and m % 3 == 0
    assert len(data) == 8 + 7*n + 4*m
    # JS accumulates deltas in typed arrays. Match their unsigned wraparound.
    index = 0
    for delta, in struct.iter_unpack('<I', data[8 + 6*n:-n]):
        index = (index + delta) & 0xffffffff
        assert index < n, index
    regions = set(data[-n:])
    assert regions == set(range(1, 10)), regions
    print(f'Relief OK: {n} vertices, {m//3} triangles, {len(regions)} material regions')


if __name__ == '__main__':
    check_page()
    check_relief()
