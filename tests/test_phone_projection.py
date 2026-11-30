"""Regression checks for the phone attachment's measured Earth view."""
import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from phone_volume import slice_coordinates


class PhoneProjectionTest(unittest.TestCase):
    def test_visible_slices_keep_the_observed_pixel(self):
        points = np.array([[-.47,.32,.04], [.53,-.68,-.07], [.08,.77,.16]])
        for inclination in [63,64,73,75]:
            c,s = np.cos(np.radians(inclination)), np.sin(np.radians(inclination))
            observed = points[:,1]*c - points[:,2]*s
            for depth in [-.13,.09]:
                xy = slice_coordinates(points,[0,1],2,depth,inclination)
                xz = slice_coordinates(points,[0,2],1,depth,inclination)
                np.testing.assert_allclose(xy[:,1]*c - depth*s, observed, atol=1e-12)
                np.testing.assert_allclose(depth*c - xz[:,1]*s, observed, atol=1e-12)
                np.testing.assert_array_equal(xy[:,0],points[:,0])
                np.testing.assert_array_equal(xz[:,0],points[:,0])

    def test_end_on_sheet_has_bounded_coordinates(self):
        points = np.array([[.2,-.6,.03]])
        for axes,normal,tilt in [([0,2],1,0),([0,1],2,90),([1,2],0,73)]:
            np.testing.assert_array_equal(slice_coordinates(points,axes,normal,.1,tilt), points[:,axes])
