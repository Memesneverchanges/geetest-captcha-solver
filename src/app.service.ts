import { Injectable } from '@nestjs/common';
import { Page } from 'puppeteer';
import puppeteer from 'puppeteer';
import { getImageOccurrence } from '@appium/opencv';
import { Jimp, JimpInstance } from 'jimp';
import {
  getBackgroundImage,
  getElementCoordinates,
  ICoordinates,
  installMouseHelper,
  waitSeconds,
} from './utils/parser';
import {
  changeByColorCurve,
  findAllBlack,
  findColorMediana,
  invertBlack,
  removeAlfa,
} from './utils/image';
import { transposeMatrix } from './utils/math';
import { ECaptchaSolveMode } from './types';

@Injectable()
export class AppService {

  async analizeImageColor(image: JimpInstance, mediana: number) {
    const originalImage = image.clone();
    invertBlack(image as any);
    changeByColorCurve(
      [
        { x1: 0, y1: 0, x2: 156, y2: 0 },
        { x1: 156, y1: 0, x2: 201, y2: 255 },
        { x1: 201, y1: 255, x2: 255, y2: 255 },
      ],
      image as any,
    );
    const imgBlackPoints = findAllBlack(image as any);
    const avgBlackOnImg =
      imgBlackPoints.YblackPoints.reduce((sum, p) => sum + p.points, 0) /
      (image.height * image.width);
    console.log('avgBlackOnImg', avgBlackOnImg);
    if (avgBlackOnImg > 0.75) {
      changeByColorCurve(
        [
          { x1: 0, y1: 0, x2: mediana, y2: 0 },
          { x1: mediana, y1: 0, x2: mediana, y2: 255 },
        ],
        originalImage as any,
      );
      image = originalImage.clone();
    }
    return image;
  }

  async tryCaptchaSliderChallenge(
    imgPartURL: string,
    imgURL: string,
    topMargin?: number,
  ) {
    let image = await Jimp.read(
      Buffer.from(imgURL.replace(/^data:image\/png;base64,/, ''), 'base64url'),
    );
    const imagePart = await Jimp.read(
      Buffer.from(
        imgPartURL.replace(/^data:image\/png;base64,/, ''),
        'base64url',
      ),
    );
    // await image.write('./captcha.png')
    // await imagePart.write('./captcha-part.png')
    const mediana = findColorMediana(image as any);
    console.log('mediana', mediana);
    // const defaultImagePartWidth = imagePart.width;
    const cuttingWidth = Math.round(imagePart.width * 1.3);

    changeByColorCurve([{ x1: 0, y1: 0, x2: 255, y2: 0 }], imagePart as any);
    removeAlfa(160, imagePart as any);
    let imgPartBlackPoints = findAllBlack(imagePart as any);
    const leftPadding = imgPartBlackPoints.XblackPoints[0].x;
    // const rightPadding =
    //   defaultImagePartWidth -
    //   imgPartBlackPoints.XblackPoints[
    //     imgPartBlackPoints.XblackPoints.length - 1
    //   ].x;
    const y1PartImg = imgPartBlackPoints.YblackPoints[0].y - 2;
    const y2PartImg =
      imgPartBlackPoints.YblackPoints[
        imgPartBlackPoints.YblackPoints.length - 1
      ].y + 2;

    if (topMargin) {
      const cuttingTopHeight = Math.round(topMargin) + y1PartImg;
      image.crop({
        y: 0,
        x: cuttingWidth,
        w: image.width - cuttingWidth,
        h: image.height,
      });

      image.crop({
        y: cuttingTopHeight,
        x: 0,
        w: image.width,
        h: y2PartImg - y1PartImg,
      });
    } else {
      image.crop({
        y: 0,
        x: cuttingWidth,
        w: image.width - cuttingWidth,
        h: image.height,
      });
    }

    imagePart.autocrop();

    image = (await this.analizeImageColor(image as any, mediana)) as any;

    // await image.write('./captcha-processing.png')
    // await imagePart.write('./captcha-part-processing.png')

    const imgBlackPoints = findAllBlack(image as any);
    imgPartBlackPoints = findAllBlack(imagePart as any);

    const maxPointsPart = {
      x: imgPartBlackPoints.XblackPoints.reduce(
        (max, p) => (p.points > max.points ? p : max),
        { x: 0, points: 0 },
      ),
      y: imgPartBlackPoints.YblackPoints.reduce(
        (max, p) => (p.points > max.points ? p : max),
        { y: 0, points: 0 },
      ),
    };

    console.log(maxPointsPart); //возможно должно быть среднее вместо максимальных значений

    console.log(imgBlackPoints.XblackPoints);

    // let sigma = this.standardDeviation(imgBlackPoints.XblackPoints.map(p=>p.points))
    const filteredBlackPoints = imgBlackPoints.XblackPoints; //.filter(x => x.points < (maxPointsPart.x.points + 1.5*sigma) && x.points > (maxPointsPart.x.points - 1.5*sigma))
    console.log(filteredBlackPoints);
    // let imgPartAreas: { x: number, points: number }[][] = [] //области x, в которых находится изображение
    // let tmpImgPartArea: { x: number, points: number }[] = []

    // for (let index = 0; index < filteredBlackPoints.length; index++) {
    //   if (tmpImgPartArea.length === 0) {
    //     tmpImgPartArea.push(filteredBlackPoints[index])
    //     continue;
    //   }
    //   if ((filteredBlackPoints[index].x - filteredBlackPoints[index - 1].x) <= 2) {
    //     tmpImgPartArea.push(filteredBlackPoints[index])
    //   }
    //   else {
    //     imgPartAreas.push(tmpImgPartArea.map(p => ({ ...p })))
    //     tmpImgPartArea = [filteredBlackPoints[index]]
    //   }
    // }

    // if (tmpImgPartArea.length >= imagePart.width) {
    //   imgPartAreas.push(tmpImgPartArea.map(p => ({ ...p })))
    // }

    // imgPartAreas = imgPartAreas.sort((a1, a2) => a2.length - a1.length).slice(0, 2) //оставили три наиболее релевантные(с большим количеством точек) зоны
    // console.log(imgPartAreas)

    const calculateScore = (
      img: JimpInstance,
      imgPart: JimpInstance,
      x: number,
      y: number,
    ) => {
      const scores: number[] = [];
      for (let i = 0; i < imgPart.height; i++) {
        for (let j = 0; j < imgPart.width; j++) {
          const imgIdx = img.getPixelIndex(j + x, i + y);
          const imgPartIdx = imgPart.getPixelIndex(j, i);
          if (imgPart.bitmap.data[imgPartIdx + 3] === 0) {
            // scores.push(128)
            continue;
          }
          const rScrore = Math.abs(
            img.bitmap.data[imgIdx] - imgPart.bitmap.data[imgPartIdx],
          );
          const gScore = Math.abs(
            img.bitmap.data[imgIdx + 1] - imgPart.bitmap.data[imgPartIdx + 1],
          );
          const bScore = Math.abs(
            img.bitmap.data[imgIdx + 2] - imgPart.bitmap.data[imgPartIdx + 2],
          );
          scores.push((rScrore + gScore + bScore) / 3);
        }
      }

      return scores.reduce((sum, score) => sum + score, 0) / scores.length;
    };

    const calculateMinScore = (
      img: JimpInstance,
      imgPart: JimpInstance,
      areas: { x: number; points: number }[][],
    ) => {
      const scores: { x: number; y: number; score: number }[] = [];

      for (const area of areas) {
        for (let i = 0; i < area.length; i++) {
          for (let y = 0; y <= img.height - imgPart.height; y++) {
            scores.push({
              y,
              x: area[i].x,
              score: calculateScore(img, imgPart, area[i].x, y),
            });
          }
        }
      }

      return scores.reduce(
        (minScore, score) => (minScore.score > score.score ? score : minScore),
        { x: 0, y: 0, score: 256 },
      );
    };

    const result = calculateMinScore(image as any, imagePart as any, [
      filteredBlackPoints,
    ]);
    console.log(result);

    const moveWidth =
      cuttingWidth - leftPadding - 18 + result.x + imagePart.width / 2;
    console.log('moveWidth ', moveWidth);
    console.log('leftPadding ', leftPadding);

    return { moveWidth, leftPadding };
  }

  tryMatchThreeCaptchaChallenge(strArr: string[][]) {
    let result: { x1: number; y1: number; x2: number; y2: number };

    strArr.forEach((row, rowIndex) =>
      row.forEach((point, pointIndex) => {
        const samePointIndex = row.findIndex(
          (p, i) => p === point && pointIndex !== i,
        );
        if (samePointIndex !== -1) {
          for (let i = 0; i < 3; i++) {
            if (![samePointIndex, pointIndex].includes(i)) {
              if (rowIndex === 0 || rowIndex === 2) {
                if (strArr[1][i] === point) {
                  result = { y1: rowIndex, x1: i, y2: 1, x2: i };
                }
              } else if (rowIndex === 1) {
                if (strArr[0][i] === point) {
                  result = { y1: rowIndex, x1: i, y2: 0, x2: i };
                } else if (strArr[2][i] === point) {
                  result = { y1: rowIndex, x1: i, y2: 2, x2: i };
                }
              }
            }
          }
        }
      }),
    );

    if (!result) {
      const TstrArr = transposeMatrix(strArr);
      TstrArr.forEach((row, rowIndex) =>
        row.forEach((point, pointIndex) => {
          const samePointIndex = row.findIndex(
            (p, i) => p === point && pointIndex !== i,
          );
          if (samePointIndex !== -1) {
            for (let i = 0; i < 3; i++) {
              if (![samePointIndex, pointIndex].includes(i)) {
                if (rowIndex === 0 || rowIndex === 2) {
                  if (TstrArr[1][i] === point) {
                    result = { y1: i, x1: rowIndex, y2: i, x2: 1 };
                  }
                } else if (rowIndex === 1) {
                  if (TstrArr[0][i] === point) {
                    result = { y1: i, x1: rowIndex, y2: i, x2: 0 };
                  } else if (TstrArr[2][i] === point) {
                    result = { y1: i, x1: rowIndex, y2: i, x2: 2 };
                  }
                }
              }
            }
          }
        }),
      );
    }

    return result;
  }

  tryGobangChallenge(strArr: (string | undefined)[][]) {
    let result: { x1: number; y1: number; x2: number; y2: number };

    strArr.forEach((row, rowIndex) => {
      const samePointsMap: any = {};

      row.forEach((point) => {
        if (point !== undefined) {
          if (samePointsMap[point]) samePointsMap[point]++;
          else samePointsMap[point] = 1;
        }
        if (samePointsMap[point] === 4) {
          const changingPointIndex = row.findIndex(
            (point) => !Object.keys(samePointsMap).includes(point),
          );
          console.log(
            'changingPointIndex',
            changingPointIndex,
            'in row',
            rowIndex,
          );

          if (changingPointIndex !== -1) {
            strArr.forEach((r, ri) => {
              if (ri !== rowIndex) {
                const samePointAnotherRowsIndex = r.findIndex(
                  (p) => p === point,
                );
                if (samePointAnotherRowsIndex !== -1) {
                  console.log(
                    'samePointAnotherRowsIndex',
                    samePointAnotherRowsIndex,
                    'in row',
                    ri,
                  );
                  result = {
                    x1: changingPointIndex,
                    y1: rowIndex,
                    x2: samePointAnotherRowsIndex,
                    y2: ri,
                  };
                }
              }
            });
          }
        }
      });
    });

    if (!result) {
      const TstrArr = transposeMatrix(strArr);
      console.log(strArr);
      console.log(TstrArr);
      TstrArr.forEach((row, rowIndex) => {
        const samePointsMap: any = {};

        row.forEach((point) => {
          if (point !== undefined) {
            if (samePointsMap[point]) samePointsMap[point]++;
            else samePointsMap[point] = 1;
          }
          if (samePointsMap[point] === 4) {
            const changingPointIndex = row.findIndex(
              (point) => !Object.keys(samePointsMap).includes(point),
            );
            console.log(
              'changingPointIndex',
              changingPointIndex,
              'in row',
              rowIndex,
            );

            if (changingPointIndex !== -1) {
              TstrArr.forEach((r, ri) => {
                if (ri !== rowIndex) {
                  const samePointAnotherRowsIndex = r.findIndex(
                    (p) => p === point,
                  );
                  if (samePointAnotherRowsIndex !== -1) {
                    console.log(
                      'samePointAnotherRowsIndex',
                      samePointAnotherRowsIndex,
                      'in row',
                      ri,
                    );
                    result = {
                      x1: rowIndex,
                      y1: changingPointIndex,
                      x2: ri,
                      y2: samePointAnotherRowsIndex,
                    };
                  }
                }
              });
            }
          }
        });
      });
    }

    if (!result) {
      const leftDiag = [
        strArr[0][0],
        strArr[1][1],
        strArr[2][2],
        strArr[3][3],
        strArr[4][4],
      ];
      const rightDiag = [
        strArr[0][4],
        strArr[1][3],
        strArr[2][2],
        strArr[3][1],
        strArr[4][0],
      ];

      [leftDiag, rightDiag].forEach((diag, diagIndex) => {
        const samePointsMap: any = {};

        diag.forEach((point) => {
          if (point !== undefined) {
            if (samePointsMap[point]) samePointsMap[point]++;
            else samePointsMap[point] = 1;
          }
          if (samePointsMap[point] === 4) {
            const changingPointIndex = diag.findIndex(
              (point) => !Object.keys(samePointsMap).includes(point),
            );
            console.log(
              'changingPointIndex',
              changingPointIndex,
              'in row',
              diagIndex,
            );

            if (changingPointIndex !== -1) {
              strArr.forEach((r, ri) => {
                let samePointAnotherRowsIndex;
                if (diagIndex === 0) {
                  samePointAnotherRowsIndex = r.findIndex(
                    (p, pi) => p === point && pi !== ri,
                  );
                } else {
                  samePointAnotherRowsIndex = r.findIndex(
                    (p, pi) => p === point && 4 - pi !== ri,
                  );
                }

                if (samePointAnotherRowsIndex !== -1) {
                  console.log(
                    'samePointAnotherRowsIndex',
                    samePointAnotherRowsIndex,
                    'in row',
                    ri,
                  );
                  if (diagIndex === 0) {
                    result = {
                      x1: changingPointIndex,
                      y1: changingPointIndex,
                      x2: samePointAnotherRowsIndex,
                      y2: ri,
                    };
                  }
                  if (diagIndex === 1) {
                    result = {
                      x1: 4 - changingPointIndex,
                      y1: changingPointIndex,
                      x2: samePointAnotherRowsIndex,
                      y2: ri,
                    };
                  }
                }
              });
            }
          }
        });
      });
    }

    return result;
  }

  async tryIconCaptchaChallenge() {
    const img = await Jimp.read('./finalBossSolving.png');
    const partImg = await Jimp.read('./zlp3.png');
    /*const { visualization } =*/ await getImageOccurrence(
      await img.getBuffer('image/png'),
      await partImg.getBuffer('image/png'),
      { threshold: 0.1 },
    );
    // fs.writeFileSync('./result.png', visualization)
  }

  async preparePuppeteerSliderChallenge(
    page: Page,
    responses: { url: string; data: Buffer }[],
    maxRetryCount = 3,
  ) {
    let retryCount = 1;
    while (retryCount <= maxRetryCount) {
      await page.waitForSelector('.geetest_window > .geetest_slice', {
        timeout: 10000,
      });
      const top = await page.evaluate(
        (el) => Math.round(el.style.top.replace('px', '') as any),
        await page.$('.geetest_window > div.geetest_slice'),
      );
      const captchaPartBgURL = await getBackgroundImage(
        page,
        '.geetest_slice > .geetest_slice_bg',
      );
      await page.waitForSelector('.geetest_window > .geetest_bg', {
        timeout: 10000,
      });
      const captchaBgURL = await getBackgroundImage(
        page,
        '.geetest_window > .geetest_bg',
      );

      const captchaBg = responses.find(
        (response) => response.url === captchaBgURL,
      );
      const captchaPart = responses.find(
        (response) => response.url === captchaPartBgURL,
      );
      let moveWidth = 100;
      try {
        const { moveWidth: mw } = await this.tryCaptchaSliderChallenge(
          captchaPart.data.toString('base64'),
          captchaBg.data.toString('base64'),
          top,
        );
        moveWidth = mw;
      } catch (e) {
        console.log(e);
      }
      await page.waitForSelector('.geetest_track > div.geetest_btn', {
        timeout: 2000,
        visible: true,
      });
      const { x, y } = await getElementCoordinates(
        page,
        '.geetest_track > div.geetest_btn',
      );

      console.log(x, y);

      const randomX = 125 * Math.random() * (Math.random() > 0.5 ? 1 : -1);
      const randomY = 125 * Math.random() * (Math.random() > 0.5 ? 1 : -1);

      await page.mouse.move(x - 100 - randomX, y - 100 - randomY);
      await page.mouse.move(x + 10.3, y + 15.6, {
        steps: 70 + Math.random() * 100,
      });
      await waitSeconds(Math.random() * 0.3 + 0.1);
      await page.mouse.down();

      await page.mouse.move(x + moveWidth, y, {
        steps: 70 + Math.random() * 100,
      });

      await page.mouse.up();

      const [succes, fail] = await Promise.allSettled([
        page.waitForSelector('.geetest_lock_success', { timeout: 4000 }),
        page.waitForSelector('.geetest_result_tips.geetest_fail', {
          timeout: 4000,
        }),
      ]);

      if (succes.status === 'fulfilled') {
        return true;
      }

      if (fail.status === 'rejected') {
        if (retryCount < maxRetryCount) {
          retryCount++;
        }
      }
    }
    return false;
  }

  async preparePuppeteerIconCrushChallenge(page: Page, maxRetryCount = 3) {
    let retryCount = 1;
    while (retryCount <= maxRetryCount) {
      await page.waitForSelector('div.geetest_subitem.geetest_match', {
        timeout: 10000,
        visible: true,
      });
      await page.waitForSelector('.geetest_item-0-0 > div[style]', {
        timeout: 10000,
        visible: true,
      });
      const icons: { background: string; coords: ICoordinates }[][] = [];
      for (let i = 0; i < 3; i++) {
        icons.push([]);
        for (let j = 0; j < 3; j++) {
          icons[i].push({
            background: await getBackgroundImage(
              page,
              `.geetest_item-${i}-${j} > div[style]`,
            ),
            coords: await getElementCoordinates(
              page,
              `.geetest_item-${i}-${j} > div[style]`,
            ),
          });
        }
      }

      const iconStrategy = this.tryMatchThreeCaptchaChallenge(
        icons.map((i) => i.map((j) => j.background)),
      );

      const firstIcon = icons[iconStrategy.y1][iconStrategy.x1];
      const secondIcon = icons[iconStrategy.y2][iconStrategy.x2];
      await page.mouse.click(firstIcon.coords.x, firstIcon.coords.y);
      await waitSeconds(0.5);
      await page.mouse.click(secondIcon.coords.x, secondIcon.coords.y);

      const [succes, fail] = await Promise.allSettled([
        page.waitForSelector('.geetest_lock_success', { timeout: 4000 }),
        page.waitForSelector('.geetest_result_tips.geetest_fail', {
          timeout: 4000,
        }),
      ]);

      if (succes.status === 'fulfilled') {
        return true;
      }

      if (fail.status === 'rejected') {
        if (retryCount < maxRetryCount) {
          retryCount++;
        }
      }
      break;
    }
    return false;
  }

  async preparePuppeteerGobangChallenge(page: Page, maxRetryCount = 3) {
    let retryCount = 1;
    while (retryCount <= maxRetryCount) {
      await page.waitForSelector('.geetest_winlinze', {
        timeout: 10000,
        visible: true,
      });
      await waitSeconds(0.5);
      await page.waitForSelector('.geetest_item > div.geetest_item-0-0');

      const icons: { background: string; coords: ICoordinates }[][] = [];
      for (let i = 0; i < 5; i++) {
        icons.push([]);
        for (let j = 0; j < 5; j++) {
          icons[i].push({
            background: await getBackgroundImage(
              page,
              `.geetest_item > div.geetest_item-${i}-${j}`,
            ),
            coords: await getElementCoordinates(
              page,
              `.geetest_item > div.geetest_item-${i}-${j}`,
            ),
          });
        }
      }

      const iconStrategy = this.tryGobangChallenge(
        icons.map((i) => i.map((j) => j.background)),
      );
      await page.waitForSelector('.geetest_subitem.geetest_winlinze', {});
      const firstIcon = icons[iconStrategy.y1][iconStrategy.x1];
      const secondIcon = icons[iconStrategy.y2][iconStrategy.x2];
      await waitSeconds(0.5);
      await page.mouse.click(
        secondIcon.coords.x + secondIcon.coords.width / 2,
        secondIcon.coords.y + secondIcon.coords.height / 2,
      );
      await waitSeconds(0.5);
      await page.mouse.click(
        firstIcon.coords.x + firstIcon.coords.width / 2,
        firstIcon.coords.y + firstIcon.coords.height / 2,
      );

      const [succes, fail] = await Promise.allSettled([
        page.waitForSelector('.geetest_lock_success', { timeout: 4000 }),
        page.waitForSelector('.geetest_result_tips.geetest_fail', {
          timeout: 4000,
        }),
      ]);

      if (succes.status === 'fulfilled') {
        return true;
      }

      if (fail.status === 'rejected') {
        if (retryCount < maxRetryCount) {
          retryCount++;
        }
      }
      break;
    }
    return false;
  }

  private async runPuppeteer() {
    const browser = await puppeteer.launch({
      defaultViewport: { width: 0, height: 0 },
      headless: false,
      args: [
        '--incognito',
        '--start-maximized',
        '--no-default-browser-check',
        '--disable-popup-blocking',
        '--disable-web-security',
        '--no-first-run',
        '--test-type',
      ],
      timeout: 60000,
    });

    const context = browser.defaultBrowserContext();
    const page = (await context.pages())[0];

    await installMouseHelper(page);

    return {
      page,
      context,
      browser,
    };
  }

  async solveGeetestCaptcha(
    mode: ECaptchaSolveMode,
    opts?: { infinite: boolean },
  ) {
    const { infinite } = opts ?? { infinite: false };

    const { browser, page } = await this.runPuppeteer();

    let responses: { url: string; data: Buffer }[] = [];

    page.on('response', async function (response) {
      if (response.status() === 200) {
        const data = await response.buffer();
        responses.push({ url: response.url(), data });
      }
    });

    await page.goto('https://www.geetest.com/en/adaptive-captcha-demo');

    await page.waitForSelector('.tab-item.tab-item-0', { timeout: 1000000 });

    do {
      await page.click('.tab-item.tab-item-0');
      await waitSeconds(1);
      switch (mode) {
        case ECaptchaSolveMode.Gobang:
          await page.click('.tab-item.tab-item-3');
          break;
        case ECaptchaSolveMode.IconCrush:
          await page.click('.tab-item.tab-item-4');
          break;
        case ECaptchaSolveMode.Slide:
          await page.click('.tab-item.tab-item-1');
          break;
      }

      await page.waitForSelector('.geetest_nextReady', { timeout: 10000 });
      await page.click('.geetest_nextReady');
      const tipSelector = await page.waitForSelector('.geetest_text_tips');
      let tipMessage: any = await (await tipSelector.getProperty('innerHTML')).jsonValue();

      if (tipMessage === 'Slide to complete the puzzle')
        await this.preparePuppeteerSliderChallenge(page, responses);

      if (
        tipMessage === 'Click and drop to line up five identical items in a row'
      )
        await this.preparePuppeteerGobangChallenge(page);

      if (
        tipMessage ===
        'Click and swap to line up three identical items in a row'
      )
        await this.preparePuppeteerIconCrushChallenge(page);

      responses = [];
    } while (infinite);

    await waitSeconds(5);
    browser.close();
  }
}
