import { JimpInstance } from 'jimp';
import { standardDeviation } from './math';

export function findAllBlack(img: JimpInstance) {
  const XblackPoints: { x: number; points: number }[] = [];
  const YblackPoints: { y: number; points: number }[] = [];
  img.scan(function (x, y, idx) {
    if (
      this.bitmap.data[idx + 0] +
        this.bitmap.data[idx + 1] +
        this.bitmap.data[idx + 2] ===
        0 &&
      this.bitmap.data[idx + 3] !== 0
    ) {
      const XpointIndex = XblackPoints.findIndex((point) => point.x === x);
      const YpointIndex = YblackPoints.findIndex((point) => point.y === y);

      if (XpointIndex !== -1) {
        XblackPoints[XpointIndex].points++;
      } else {
        XblackPoints.push({ x, points: 1 });
      }

      if (YpointIndex !== -1) {
        YblackPoints[YpointIndex].points++;
      } else {
        YblackPoints.push({ y, points: 1 });
      }
    }
  });
  XblackPoints.sort((a, b) => a.x - b.x);
  YblackPoints.sort((a, b) => a.y - b.y);
  return {
    XblackPoints,
    YblackPoints,
  };
}

export function filterBlack(value: number, img: JimpInstance) {
  img.scan(function (x, y, idx) {
    for (let i = 0; i <= 2; i++)
      if (this.bitmap.data[idx + i] < value) this.bitmap.data[idx + i] = 0;
  });
}

export function changeByColorCurve(
  lines: { x1: number; x2: number; y1: number; y2: number }[],
  img: JimpInstance,
) {
  img.scan(function (x, y, idx) {
    for (let i = 0; i <= 2; i++) {
      for (const line of lines) {
        if (
          line.x1 <= this.bitmap.data[idx + i] &&
          this.bitmap.data[idx + i] <= line.x2
        ) {
          const firstPoint = line.y1 ? line.x1 / line.y1 : 0;
          const secondPoint = line.y2 ? line.x2 / line.y2 : 0;
          this.bitmap.data[idx + i] = Math.round(
            Number(
              ((firstPoint + secondPoint) / (line.y1 && line.y2 ? 2 : 1)) *
                this.bitmap.data[idx + i],
            ),
          );
        }
      }
    }
  });
}

export function removeAlfa(value: number, img: JimpInstance) {
  img.scan(function (x, y, idx) {
    this.bitmap.data[idx + 3] = this.bitmap.data[idx + 3] < value ? 0 : 255;
  });
}

export function invertBlack(
  img: JimpInstance,
  maxRGBValue = 50,
  maxStandardDeviation = 10,
) {
  img.scan((x, y, idx) => {
    if (
      standardDeviation([
        img.bitmap.data[idx + 0],
        img.bitmap.data[idx + 1],
        img.bitmap.data[idx + 2],
      ]) < maxStandardDeviation &&
      Math.min(
        img.bitmap.data[idx + 0],
        img.bitmap.data[idx + 1],
        img.bitmap.data[idx + 2],
      ) < maxRGBValue
    ) {
      for (let i = 0; i <= 2; i++)
        img.bitmap.data[idx + i] = Math.abs(img.bitmap.data[idx + i] - 255);
    }
  });
}

//   export function monochromeImg(img: JimpInstance, maxRGBValue = 50, maxStandardDeviation = 10) {
//     img.scan((x, y, idx) => {

//       if ((this.standardDeviation([img.bitmap.data[idx + 0], img.bitmap.data[idx + 1], img.bitmap.data[idx + 2]]) < maxStandardDeviation) && Math.min(img.bitmap.data[idx + 0], img.bitmap.data[idx + 1], img.bitmap.data[idx + 2]) < maxRGBValue) {

//         for (let i = 0; i <= 2; i++)
//           img.bitmap.data[idx + i] = Math.abs(img.bitmap.data[idx + i] - 255)
//       }

//     })
//   }

export function findColorMediana(img: JimpInstance) {
  const colorValues: number[] = [];
  img.scan((x, y, idx) => {
    // colorValues.push((0.2126 * img.bitmap.data[idx] + 0.7152 * img.bitmap.data[idx + 1] + 0.0722 * img.bitmap.data[idx + 2]))
    colorValues.push(
      [
        img.bitmap.data[idx],
        img.bitmap.data[idx + 1],
        img.bitmap.data[idx + 2],
      ].reduce((max, i) => (max > i ? max : i), 0),
    );
  });
  colorValues.sort((a, b) => a - b);
  return colorValues[Math.round((colorValues.length - 1) / 2)];
}
