import { Component, HostListener, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { CropDialogComponent, CropResult } from '../../components/crop-dialog/crop-dialog.component';
import { OcrProgress, OcrService } from '../../services/ocr.service';
import { TranslationService } from '../../services/translation.service';
import { TyphoonOcrService } from '../../services/typhoon-ocr.service';
import { MangaOcrService } from '../../services/manga-ocr.service';

type Stage = 'idle' | 'ocr' | 'translate' | 'done' | 'error';

@Component({
  selector: 'app-snippet-tool',
  standalone: true,
  imports: [CommonModule, RouterLink, CropDialogComponent],
  templateUrl: './snippet-tool.component.html',
  styleUrls: ['./snippet-tool.component.scss'],
})
export class SnippetToolComponent implements OnDestroy {
  readonly ocrLanguages = [
    { code: 'jpn', label: 'ญี่ปุ่น' },
    { code: 'jp-manga', label: 'ญี่ปุ่น (MangaOCR)' },
    { code: 'eng', label: 'อังกฤษ' },
    { code: 'tha', label: 'ไทย' },
    { code: 'chi_sim', label: 'จีน' },
  ];

  readonly targetLanguages = [
    { code: 'th', label: 'ไทย' },
    { code: 'ja', label: 'ญี่ปุ่น' },
    { code: 'en', label: 'อังกฤษ' },
    { code: 'zh-CN', label: 'จีน' },
  ];

  targetLang = 'th';

  private readonly languageLabels: Record<string, string> = {
    ja: 'ญี่ปุ่น',
    en: 'อังกฤษ',
    th: 'ไทย',
    'zh-CN': 'จีน',
    ko: 'เกาหลี',
    auto: 'อัตโนมัติ',
  };

  showCropDialog = false;
  croppedImage = '';
  pendingPaste = '';
  settingsOpen = false;

  popupVisible = false;
  popupPosition = { left: 16, top: 16 };

  ocrLang = 'jpn';
  includeEnglish = true;
  detectedLang = '';

  stage: Stage = 'idle';
  statusText = '';
  ocrProgress = 0;
  ocrText = '';
  translation = '';
  translationSource = '';
  errorMessage = '';

  private requestId = 0;

  constructor(
    public ocrSvc: OcrService,
    public translationSvc: TranslationService,
    public typhoonSvc: TyphoonOcrService,
    public mangaOcrSvc: MangaOcrService
  ) {}

  ngOnDestroy(): void {
    this.requestId++;
    void this.ocrSvc.terminate();
  }

  get sourceLabel(): string {
    return this.languageLabels[this.translationSource] ?? this.translationSource;
  }

  get targetLabel(): string {
    return this.languageLabels[this.targetLang] ?? this.targetLang;
  }

  setTargetLang(event: Event): void {
    this.targetLang = (event.target as HTMLSelectElement).value;
  }

  // Tesseract can read several scripts at once, e.g. "tha+eng" for Thai pages with English words.
  get effectiveOcrLang(): string {
    return this.includeEnglish && this.ocrLang !== 'eng' ? `${this.ocrLang}+eng` : this.ocrLang;
  }

  toggleEnglish(event: Event): void {
    this.includeEnglish = (event.target as HTMLInputElement).checked;
  }

  openCropDialog(): void {
    this.pendingPaste = '';
    this.showCropDialog = true;
  }

  closeCropDialog(): void {
    this.showCropDialog = false;
    this.pendingPaste = '';
  }

  // Print Screen → Ctrl+V anywhere on this page opens the crop dialog with the screenshot.
  @HostListener('document:paste', ['$event'])
  onPaste(event: ClipboardEvent): void {
    if (this.showCropDialog) return; // The dialog handles pasting itself.

    const items = event.clipboardData?.items;
    if (!items) return;

    for (const item of Array.from(items)) {
      if (!item.type.startsWith('image/')) continue;
      const file = item.getAsFile();
      if (!file) return;

      const reader = new FileReader();
      reader.onload = () => {
        this.pendingPaste = String(reader.result ?? '');
        this.showCropDialog = true;
      };
      reader.readAsDataURL(file);
      event.preventDefault();
      return;
    }
  }

  setOcrLang(event: Event): void {
    this.ocrLang = (event.target as HTMLSelectElement).value;
  }

  toggleTyphoon(event: Event): void {
    this.typhoonSvc.setEnabled((event.target as HTMLInputElement).checked);
  }

  saveTyphoonKey(event: Event): void {
    this.typhoonSvc.setApiKey((event.target as HTMLInputElement).value);
  }

  saveMangaOcrUrl(event: Event): void {
    this.mangaOcrSvc.setServiceUrl((event.target as HTMLInputElement).value);
  }

  closePopup(): void {
    this.popupVisible = false;
    this.requestId++;
  }

  async retry(): Promise<void> {
    if (this.croppedImage) await this.processImage(this.croppedImage);
  }

  async onCropped(result: CropResult): Promise<void> {
    this.showCropDialog = false;
    this.croppedImage = result.dataUrl;
    this.positionPopup(result.rect);
    this.popupVisible = true;
    await this.processImage(result.dataUrl);
  }

  copyTranslation(): void {
    if (!this.translation) return;
    void navigator.clipboard.writeText(this.translation).catch(() => undefined);
  }

  private positionPopup(rect: { x: number; y: number; width: number; height: number }): void {
    const margin = 12;
    const width = Math.min(380, window.innerWidth - margin * 2);
    const estimatedHeight = 220;

    let left = rect.x + rect.width / 2 - width / 2;
    left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));

    let top = rect.y + rect.height + margin;
    if (top + estimatedHeight > window.innerHeight) {
      top = Math.max(margin, rect.y - estimatedHeight - margin);
    }

    this.popupPosition = { left, top };
  }

  private async processImage(image: string): Promise<void> {
    const requestId = ++this.requestId;

    this.stage = 'ocr';
    this.statusText = 'กำลังอ่านข้อความจากภาพ...';
    this.ocrProgress = 0;
    this.ocrText = '';
    this.translation = '';
    this.errorMessage = '';

    const onProgress = (progress: OcrProgress) => {
      if (requestId !== this.requestId) return;
      this.ocrProgress = Math.round((progress.progress ?? 0) * 100);
      this.statusText = this.thaiStatus(progress.status);
    };

    try {
      // The language is chosen by the user – no automatic switching.
      const lang = this.ocrLang;

      let text: string;
      if (lang === 'jp-manga') {
        this.statusText = 'กำลังอ่านด้วย MangaOCR...';
        text = await this.mangaOcrSvc.recognize(image);
      } else if (lang === 'tha' && this.typhoonSvc.isReady) {
        this.statusText = 'กำลังอ่านภาษาไทยด้วย Typhoon OCR...';
        text = await this.typhoonSvc.recognize(image);
      } else {
        const result = await this.ocrSvc.recognize(image, this.effectiveOcrLang, onProgress);
        text = result.text;
      }
      if (requestId !== this.requestId) return;

      this.detectedLang = lang;
      this.ocrText = text;

      if (!text) {
        this.stage = 'error';
        this.errorMessage = 'ไม่พบข้อความในพื้นที่ที่เลือก ลองครอปให้ชิดข้อความมากขึ้น';
        return;
      }

      this.stage = 'translate';
      this.statusText = `กำลังแปลเป็น${this.targetLabel}...`;
      const source = this.ocrToTranslationLang(lang);
      this.translationSource = source;
      const translated = await this.translationSvc.translateText(text, {
        source,
        target: this.targetLang,
      });
      if (requestId !== this.requestId) return;

      if (translated.startsWith('ไม่สามารถแปลอัตโนมัติได้')) {
        this.stage = 'error';
        this.errorMessage = 'แปลไม่สำเร็จ – ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่';
        return;
      }

      this.translation = translated;
      this.stage = 'done';
    } catch (error) {
      if (requestId !== this.requestId) return;
      this.stage = 'error';
      this.errorMessage = this.describeError(error);
    }
  }

  private describeError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'เชื่อมต่อ MangaOCR service ไม่ได้ – เปิด service ที่ port 8000 ก่อน (หรือแก้ URL ในตั้งค่า OCR)';
      }
      if (error.status === 401 || error.status === 403) {
        return 'Typhoon API key ไม่ถูกต้องหรือหมดอายุ';
      }
      if (error.status === 429) {
        return 'Typhoon OCR ถูกจำกัดจำนวนครั้ง (20 ครั้ง/นาที) – รอสักครู่แล้วลองใหม่';
      }
      return `OCR service ตอบกลับผิดพลาด (${error.status})`;
    }
    if (error instanceof Error) {
      if (error.message === 'missing-typhoon-api-key') return 'ยังไม่ได้ใส่ Typhoon API key';
      return `อ่านหรือแปลไม่สำเร็จ: ${error.message}`;
    }
    return 'อ่านหรือแปลไม่สำเร็จ กรุณาลองใหม่';
  }

  private ocrToTranslationLang(ocrLang: string): string {
    if (ocrLang === 'jp-manga') return 'ja';
    if (ocrLang.startsWith('jpn')) return 'ja';
    if (ocrLang.startsWith('tha')) return 'th';
    if (ocrLang.startsWith('eng')) return 'en';
    if (ocrLang.startsWith('chi')) return 'zh-CN';
    return 'auto';
  }

  private thaiStatus(status: string): string {
    const labels: Record<string, string> = {
      'loading tesseract core': 'กำลังโหลด OCR engine',
      'initializing tesseract': 'กำลังเริ่มต้น OCR',
      'loading language traineddata': 'กำลังโหลดข้อมูลภาษา',
      'initializing api': 'กำลังเตรียมระบบ',
      'recognizing text': 'กำลังอ่านข้อความจากภาพ',
    };
    return labels[status] ?? status;
  }
}
