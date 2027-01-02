#!/usr/bin/env python3
"""Rebuild notes/four-agents/cloth.bin, the table behind the playable Figure 2.

    python3 tools/bake_notes_cloth.py --tea ~/trajectory-encoder-agent

Run it with the Python environment of the Trajectory Encoder Agent (miya9756/trajectory-encoder-agent,
branch sparse-v2 or later: it needs paper/make_method_figure.py and archives/cloth-garment-22.trc).

What is in the file, after gunzip, little-endian: five uint16 (points, columns, triangles, columns used
for the motion, frames), the scale of each motion column (float32), the motion curves (int16), and then
three integer arrays as a plane of low bytes and a plane of high bytes:
  near    a point's place minus the places of its four nearest earlier neighbours
  faces   the triangles, each index minus the one before, signs folded in
  table   each number minus the plain average of its neighbours' numbers, signs folded in, column by column
The points stand in the order in which the compressor reads them, so neighbours always come first.
play.js undoes this in `read`. The motion is fitted to the first 16 columns, every second frame.
"""
import argparse
import gzip
import sys
from pathlib import Path

import numpy as np

COLUMNS, STEP = 16, 2


def table(tea):
    """The numbers, the reading order, the neighbours, the triangles and the decoded positions."""
    sys.dont_write_bytecode = True
    sys.path[:0] = [str(tea / 'paper'), str(tea)]
    import make_method_figure as figure
    from trajectory_codec import sparse_archive

    field, own, _, seen = figure.watch(sparse_archive.recode(figure.load(figure.ARCHIVE)))
    order = np.asarray(seen['order']).astype(int)
    return (
        np.asarray(own['weights']).astype(int)[order],
        order,
        np.asarray(seen['nb']).astype(int)[:, :4],   # already places in the reading order
        np.asarray(field.triangles).astype(int),
        np.asarray(field.positions).astype(float)[order],
    )


def planes(a):
    return (a & 255).astype(np.uint8).tobytes() + (a >> 8).astype(np.uint8).tobytes()


def folded(a):
    a = np.where(a > 0, 2 * a - 1, -2 * a)
    assert a.max() < 65536
    return a


def pack(numbers, order, near, faces, positions):
    points, columns = numbers.shape
    here = np.arange(points)
    place = np.empty(points, int)
    place[order] = here
    faces = place[faces]
    faces = faces[np.lexsort(faces.T[::-1])]
    usable = np.array([len(set(r)) == 4 and r.max() < points for r in near])
    assert (near[usable] < here[usable, None]).all()
    near = np.where(usable[:, None], near, here[:, None])        # itself: a point without neighbours
    mean = np.where(usable[:, None], np.floor(numbers[near].sum(1) / 4 + .5), 0).astype(int)

    moved = positions - positions.mean(0)                        # the cloth stays in the middle
    frames = moved.shape[1]
    curves = np.linalg.lstsq(numbers[:, :COLUMNS].astype(float), moved.reshape(points, -1), rcond=None)[0]
    curves = curves.reshape(COLUMNS, frames, 3)[:, ::STEP]
    scale = np.abs(curves).max((1, 2)) / 32767
    head = np.array([points, columns, len(faces), COLUMNS, curves.shape[1]], '<u2')
    return b''.join((
        head.tobytes(), scale.astype('<f4').tobytes(),
        np.rint(curves / scale[:, None, None]).astype('<i2').tobytes(),
        planes(here[:, None] - near), planes(folded(np.diff(faces.ravel(), prepend=0))),
        planes(folded(numbers - mean).T),
    ))


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    p.add_argument('--tea', type=Path, required=True, help='a checkout of the Trajectory Encoder Agent')
    p.add_argument('--out', type=Path, default=Path(__file__).parents[1] / 'notes/four-agents/cloth.bin')
    a = p.parse_args()
    data = gzip.compress(pack(*table(a.tea.expanduser().resolve())), 9, mtime=0)
    a.out.write_bytes(data)
    print(f'{a.out}: {len(data):,} bytes')
