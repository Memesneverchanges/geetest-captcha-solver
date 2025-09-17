import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';
import { ECaptchaSolveMode } from './types';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get('solve/slide')
  tryCaptchaSlideChallenge() {
    this.appService.solveGeetestCaptcha(ECaptchaSolveMode.Slide);
    return 'Starting';
  }

  @Get('solve/gobang')
  tryCaptchaGobangChallenge() {
    this.appService.solveGeetestCaptcha(ECaptchaSolveMode.Gobang);
    return 'Starting';
  }

  @Get('solve/icon-crush')
  tryCaptchaIconCrushChallenge() {
    this.appService.solveGeetestCaptcha(ECaptchaSolveMode.IconCrush);
    return 'Starting';
  }

}
