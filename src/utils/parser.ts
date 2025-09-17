import { Page } from 'puppeteer';

export async function waitSeconds(seconds) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, seconds * 1000);
  });
}

export async function installMouseHelper(page) {
  await page.evaluateOnNewDocument(() => {
    // Install mouse helper only for top-level frame.
    if (window !== window.parent) return;
    window.addEventListener(
      'DOMContentLoaded',
      () => {
        const box = document.createElement('puppeteer-mouse-pointer');
        const styleElement = document.createElement('style');
        styleElement.innerHTML = `
          puppeteer-mouse-pointer {
            pointer-events: none;
            position: absolute;
            top: 0;
            z-index: 2147483647;
            left: 0;
            width: 20px;
            height: 20px;
            background: rgba(0,0,0,.4);
            border: 1px solid white;
            border-radius: 10px;
            margin: -10px 0 0 -10px;
            padding: 0;
            transition: background .2s, border-radius .2s, border-color .2s;
          }
          puppeteer-mouse-pointer.button-1 {
            transition: none;
            background: rgba(0,0,0,0.9);
          }
          puppeteer-mouse-pointer.button-2 {
            transition: none;
            border-color: rgba(0,0,255,0.9);
          }
          puppeteer-mouse-pointer.button-3 {
            transition: none;
            border-radius: 4px;
          }
          puppeteer-mouse-pointer.button-4 {
            transition: none;
            border-color: rgba(255,0,0,0.9);
          }
          puppeteer-mouse-pointer.button-5 {
            transition: none;
            border-color: rgba(0,255,0,0.9);
          }
        `;
        document.head.appendChild(styleElement);
        document.body.appendChild(box);
        document.addEventListener(
          'mousemove',
          (event) => {
            box.style.left = event.pageX + 'px';
            box.style.top = event.pageY + 'px';
            updateButtons(event.buttons);
          },
          true,
        );
        document.addEventListener(
          'mousedown',
          (event) => {
            updateButtons(event.buttons);
            box.classList.add('button-' + event.which);
          },
          true,
        );
        document.addEventListener(
          'mouseup',
          (event) => {
            updateButtons(event.buttons);
            box.classList.remove('button-' + event.which);
          },
          true,
        );
        function updateButtons(buttons) {
          for (let i = 0; i < 5; i++)
            box.classList.toggle('button-' + i, (buttons & (1 << i)) as any);
        }
      },
      false,
    );
  });
}

export interface ICoordinates {
  x: number;
  y: number;
  width: number;
  height: number;
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export async function getElementCoordinates(
  page: Page,
  selector: string,
): Promise<ICoordinates> {
  const arr: number[] = Object.values(
    await page.evaluate(
      (el) => el.getBoundingClientRect().toJSON(),
      await page.$(selector),
    ),
  );
  return {
    x: arr[0],
    y: arr[1],
    width: arr[2],
    height: arr[3],
    top: arr[4],
    right: arr[5],
    bottom: arr[6],
    left: arr[7],
  };
}

export async function getBackgroundImage(page: Page, selector: string) {
  try {
    const backgroundImage = await page.evaluate(
      (el) => window.getComputedStyle(el).backgroundImage,
      await page.$(selector),
    );

    return backgroundImage.match(/url\("(.*)"/)[1];
  } catch (e) {
    console.error(e);
    return undefined;
  }
}
