# Skyline of an equirectangular panorama: per azimuth column, the elevation (degrees) of the first non-sky pixel from the zenith.
import numpy as np, cv2
def skyline(img, W=1440):
    H = W // 2; im = cv2.resize(img, (W, H), interpolation=cv2.INTER_AREA)
    k = cv2.getStructuringElement(cv2.MORPH_RECT, (5, 5)); cl = cv2.morphologyEx(im, cv2.MORPH_CLOSE, k)        # wires, aerials and birds are thin and dark: closed away
    cl = cv2.medianBlur(cl, 5); lab = cv2.cvtColor(cl, cv2.COLOR_BGR2LAB).astype(np.float32)
    g = np.abs(cv2.Sobel(lab[..., 0], cv2.CV_32F, 0, 1, ksize=3)) + np.abs(cv2.Sobel(lab[..., 0], cv2.CV_32F, 1, 0, ksize=3)) + 2 * (np.abs(cv2.Sobel(lab[..., 1], cv2.CV_32F, 0, 1, ksize=3)) + np.abs(cv2.Sobel(lab[..., 2], cv2.CV_32F, 0, 1, ksize=3)))
    hsv = cv2.cvtColor(cl, cv2.COLOR_BGR2HSV); V = hsv[..., 2].astype(np.float32); S = hsv[..., 1].astype(np.float32); Hh = hsv[..., 0].astype(np.float32)
    top = V[: H // 12]; vref = np.percentile(top, 30)                                                         # brightness of the sky at the zenith
    bluish = (Hh > 90) & (Hh < 135) & (S > 40)
    cand = (g < 36) & ((V > min(vref - 45, 170)) | (bluish & (V > 90))) & ((S < 70) | bluish)                  # smooth, bright or blue
    cand[:3] = True
    # sky = candidate pixels connected to the top row (the panorama wraps round)
    pad = np.concatenate([cand[:, -2:], cand, cand[:, :2]], 1).astype(np.uint8)
    n, lbl = cv2.connectedComponents(pad, connectivity=4); sky = lbl == lbl[0, 2]; sky = sky[:, 2:-2]
    # whatever is not sky and does not reach the bottom of the picture is a cloud edge, a bird, a wire: sky too
    ns = np.concatenate([~sky[:, -2:], ~sky, ~sky[:, :2]], 1).astype(np.uint8); ns = cv2.morphologyEx(ns, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (9, 9))); n2, l2 = cv2.connectedComponents(ns, connectivity=8)
    keep = np.zeros(n2, bool); keep[np.unique(l2[int(H * 0.62)])] = True; keep[0] = False; sky = ~keep[l2][:, 2:-2]
    first = np.argmax(~sky, axis=0); first[sky.all(0)] = H
    el = 90.0 - (first + 0.0) / H * 180.0
    return el, sky, im
