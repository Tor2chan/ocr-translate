import { Injectable } from '@angular/core';
import { TranslationBaseService } from './translation-base.service';

@Injectable({ providedIn: 'root' })
export class TranslationService extends TranslationBaseService {
  constructor() {
    super();
    // Default pair for manga: Japanese source, Thai target
    this.translationLanguages = {
      source: 'ja',
      target: 'th',
    };
  }
}
