import { Component, Input, EventEmitter, Output } from '@angular/core';
import { TranslationService } from '../../services/translation.service';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-translation-tool',
  templateUrl: './translation-tool.component.html',
  styleUrls: ['./translation-tool.component.scss'],
  standalone: true,
  imports: [CommonModule],
})
export class TranslationToolComponent {
  @Input() showInlineTranslation = true;
  @Input() showPopupTranslation = true;

  @Output() wordSelected = new EventEmitter<string>();

  currentTranslation = '';
  isTranslating = false;
  hoveredWord = '';
  savedWords: string[] = [];

  readonly languages = [
    { code: 'ja', label: 'ญี่ปุ่น' },
    { code: 'en', label: 'อังกฤษ' },
    { code: 'th', label: 'ไทย' },
    { code: 'zh-CN', label: 'จีน' },
  ];

  constructor(public translationSvc: TranslationService) {}

  get sourceLanguage(): string {
    return this.translationSvc.translationLanguages.source;
  }

  get targetLanguage(): string {
    return this.translationSvc.translationLanguages.target;
  }

  setSource(event: Event): void {
    this.translationSvc.translationLanguages = {
      ...this.translationSvc.translationLanguages,
      source: (event.target as HTMLSelectElement).value,
    };
  }

  setTarget(event: Event): void {
    this.translationSvc.translationLanguages = {
      ...this.translationSvc.translationLanguages,
      target: (event.target as HTMLSelectElement).value,
    };
  }

  onWordClick(word: string): void {
    this.wordSelected.emit(word);
    this.hoveredWord = word;
    this.showWordTranslation(word);
  }

  searchWord(input: HTMLInputElement): void {
    const word = input.value.trim();
    if (!word) return;

    this.hoveredWord = word;
    this.showWordTranslation(word);
    if (!this.savedWords.includes(word)) {
      this.savedWords.push(word);
    }
    input.value = '';
  }

  async showWordTranslation(word: string): Promise<void> {
    this.isTranslating = true;
    try {
      this.currentTranslation = await this.translationSvc.translateWord(word);
    } finally {
      this.isTranslating = false;
    }
  }

  hideWordTranslation(): void {
    this.hoveredWord = '';
    this.currentTranslation = '';
  }

  toggleInlineTranslation(): void {
    this.showInlineTranslation = !this.showInlineTranslation;
  }

  togglePopupTranslation(): void {
    this.showPopupTranslation = !this.showPopupTranslation;
  }

  async copyTranslation(): Promise<void> {
    if (!this.currentTranslation) return;
    try {
      await navigator.clipboard.writeText(this.currentTranslation);
    } catch {
      // Clipboard may be unavailable – ignore silently.
    }
  }
}
