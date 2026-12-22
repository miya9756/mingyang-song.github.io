#!/usr/bin/env python3
"""Check the illustration page, its local assets and the Blender relief offline."""
import gzip
from html.parser import HTMLParser
from pathlib import Path
import struct

ROOM = Path(__file__).resolve().parents[1] / 'misc/museum/room'


class Illustration(HTMLParser):
    def __init__(self, directory):
        super().__init__()
        self.ids = set()
        self.directory = directory
        self.exhibits = set()
        self.in_navigation = False
        self.canvases = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if 'id' in attrs:
            assert attrs['id'] not in self.ids, attrs['id']
            self.ids.add(attrs['id'])
        if tag == 'canvas':
            self.canvases.append(attrs['id'])
        if tag in ('img', 'script') and 'src' in attrs:
            source = attrs['src'].partition('?')[0]
            assert (self.directory / source).is_file(), source
        if attrs.get('id') == 'poster':
            assert 'hidden' not in attrs and attrs.get('alt')
            expected = 'lamplight.webp' if self.directory == ROOM else 'print.webp'
            assert attrs['src'] == expected
        if tag == 'nav' and 'works-nav' in attrs.get('class', '').split():
            self.in_navigation = True
        if tag == 'a' and self.in_navigation:
            self.exhibits.add((self.directory / attrs['href']).resolve())

    def handle_endtag(self, tag):
        if tag == 'nav':
            self.in_navigation = False


def check_page(directory):
    page = Illustration(directory)
    source = (directory / 'index.html').read_text(encoding='utf-8')
    page.feed(source)
    page.close()
    assert page.canvases == ['gl']
    assert {'poster', 'pause', 'relight', 'lift', 'reset', 'expand'} <= page.ids
    assert '3D salon' not in source and 'walk-toggle' not in page.ids
    assert 'tilt' not in source.lower() and 'Reset view' not in source
    assert page.exhibits == {ROOM, ROOM / 'lilies', ROOM / 'madoka'}
    assert 'print-view' not in page.ids and 'data-work' not in source
    for asset in ('viewer.js', 'room.css', 'lamplight.js', 'lighting.js',
                  'lilies/animation.js', 'lilies/rig.js', 'lilies/light.js', 'lilies/curls.webp',
                  'lilies/ground.webp', 'lilies/lilies.webp', 'lilies/water.png',
                  'madoka/animation.js', 'madoka/rig.js', 'madoka/matte.png',
                  'vendor/three.webgpu.min.js', 'vendor/three.core.min.js'):
        assert (ROOM / asset).is_file(), asset
    print(f'{directory.name}: poster, controls and navigation OK')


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
    check_page(ROOM)
    check_page(ROOM / 'lilies')
    check_page(ROOM / 'madoka')
    check_relief()
