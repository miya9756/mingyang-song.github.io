#!/usr/bin/env python3
"""Check the painted water, height and colour maps offline. Requires Pillow."""
from pathlib import Path
from PIL import Image

ROOM = Path(__file__).resolve().parents[1] / 'misc/museum/room'


def check_maps():
    # Tap positions and the TSL water shader use the original drawing's pixel coordinates.
    for name, mode in [('lamplight.webp', 'RGB'), ('relief.png', 'L'), ('currents.png', 'RGB')]:
        with Image.open(ROOM / name) as im:
            assert im.size == (1200, 750) and im.mode == mode, name
            assert all(lo < hi for lo, hi in (band.getextrema() for band in im.split())), name

    with Image.open(ROOM / 'currents.png') as flow:
        # Blue is pool coverage. The other channels store signed flow around 128.
        for xy in [(570, 704), (259, 96), (570, 700)]:
            assert flow.getpixel(xy)[2] > 200, f'Ripple starts outside the water at {xy}'
        for xy in [(710, 100), (500, 90), (745, 410), (886, 444)]:
            assert flow.getpixel(xy) == (128, 128, 0), f'Unexpected water over the drawing at {xy}'
        red, green, blue = flow.split()
        moving = sum(count for i, count in enumerate(green.histogram()) if i != 128)
        wet = sum(blue.histogram()[1:])
        assert red.getextrema()[0] < 128 < red.getextrema()[1]
        assert moving and wet
        print(f'Water OK: {wet} pool pixels, {moving} pixels with vertical flow')


def check_lily_flow():
    # RG encodes the tangent in image coordinates, blue the painted area.
    with Image.open(ROOM / 'lilies/water.png') as flow:
        assert flow.mode == 'RGB' and flow.size == (1200, 849)
        for xy in [(116, 758), (140, 733), (163, 707)]:
            r, g, coverage = flow.getpixel(xy)
            assert coverage > 200 and r > 128 and g > 128, xy
        for xy in [(1124, 816), (902, 811)]:
            r, g, coverage = flow.getpixel(xy)
            assert coverage > 200 and r > 128 and g < 128, xy
        for xy in [(103, 622), (1075, 747), (718, 689), (585, 320)]:
            assert flow.getpixel(xy)[2] == 0, xy
    print('Lilies: flow direction, keyboard drop and dry areas OK')


if __name__ == '__main__':
    check_maps()
    check_lily_flow()
