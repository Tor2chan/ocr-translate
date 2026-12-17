import { Component, ElementRef, Input, OnChanges, OnDestroy, SimpleChanges, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslationService } from '../../services/translation.service';
import { OcrService } from '../../services/ocr.service';

@Component({
  selector: 'app-manga-viewer',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './manga-viewer.component.html',
  styleUrls: ['./manga-viewer.component.scss'],
})
export class MangaViewerComponent implements OnChanges, OnDestroy {
  @Input() pageUrl = '';
  @Input() pageNumber = 1;
  @Input() totalPages = 1;

  readonly ocrLanguages = [
    { code: 'jpn', label: 'ญี่ปุ่น' },
    { code: 'eng', label: 'อังกฤษ' },
    { code: 'tha', label: 'ไทย' },
    { code: 'chi_sim', label: 'จีน' },
  ];

  imageFailed = false;
  showTranslation = false;
  currentText = '';
  isTranslated = false;
  isTranslating = false;

  ocrLang = 'jpn';
  includeEnglish = true;
  isOcrRunning = false;
  ocrProgress = 0;
  ocrStatus = '';
  ocrError = '';

  imageTranslation = '';
  isTranslatingImage = false;
  imageTranslationError = '';
  imageTranslationSource = '';
  private translationRequestId = 0;

  private readonly languageLabels: Record<string, string> = {
    ja: 'ญี่ปุ่น',
    en: 'อังกฤษ',
    th: 'ไทย',
    'zh-CN': 'จีน',
    ko: 'เกาหลี',
    auto: 'อัตโนมัติ',
  };

  // Image uploaded by the user (data URL) – takes priority over the page URL.
  localImageUrl = '';

  private sourceText = 'これはマンガのサンプルテキストです。';

  @ViewChild('pageImage') pageImgRef?: ElementRef<HTMLImageElement>;

  constructor(
    public translationSvc: TranslationService,
    private ocrSvc: OcrService
  ) {}

  get displayUrl(): string {
    return this.localImageUrl || this.pageUrl;
  }

  get translationSourceLabel(): string {
    return this.languageLabels[this.imageTranslationSource] ?? this.imageTranslationSource;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['pageUrl']) {
      this.localImageUrl = '';
      this.imageFailed = false;
      this.showTranslation = false;
      this.currentText = '';
      this.isTranslated = false;
      this.ocrError = '';
      this.sourceText = 'これはマンガのサンプルテキストです。';
      this.translationRequestId++;
      this.imageTranslation = '';
      this.imageTranslationError = '';
      this.isTranslatingImage = false;
    }
  }

  ngOnDestroy(): void {
    void this.ocrSvc.terminate();
  }

  onImageLoad(): void {
    this.imageFailed = false;
  }

  onImageError(): void {
    this.imageFailed = true;
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      this.localImageUrl = String(reader.result ?? '');
      this.imageFailed = false;
      this.ocrError = '';
    };
    reader.readAsDataURL(file);
    input.value = '';
  }

  setOcrLang(event: Event): void {
    this.ocrLang = (event.target as HTMLSelectElement).value;
  }

  // Tesseract can read several scripts at once, e.g. "tha+eng" for Thai pages with English words.
  get effectiveOcrLang(): string {
    return this.includeEnglish && this.ocrLang !== 'eng' ? `${this.ocrLang}+eng` : this.ocrLang;
  }

  toggleEnglish(event: Event): void {
    this.includeEnglish = (event.target as HTMLInputElement).checked;
  }

  toggleTranslation(): void {
    this.showTranslation = !this.showTranslation;
    if (this.showTranslation && !this.currentText) {
      this.currentText = this.sourceText;
      this.isTranslated = false;
    }
  }

  async translateCurrentPage(): Promise<void> {
    if (!this.sourceText) return;

    this.isTranslating = true;
    try {
      this.currentText = await this.translationSvc.translateText(this.sourceText);
      this.isTranslated = true;
      this.showTranslation = true;
    } finally {
      this.isTranslating = false;
    }
  }

  async runOcr(): Promise<void> {
    if (!this.displayUrl || this.imageFailed) {
      this.ocrError = 'ไม่มีรูปภาพให้อ่านข้อความ';
      return;
    }

    this.isOcrRunning = true;
    this.ocrError = '';
    this.ocrProgress = 0;
    this.ocrStatus = 'กำลังเตรียม OCR...';

    try {
      const image = await this.rasterizePage();
      if (!image) {
        this.ocrError =
          'ไม่สามารถอ่านข้อมูลรูปภาพได้ – เว็บต้นทางไม่อนุญาต CORS ลองอัปโหลดไฟล์รูปเอง หรือใช้ URL รูปอื่น';
        return;
      }

      const { text } = await this.ocrSvc.recognize(image, this.effectiveOcrLang, (progress) => {
        this.ocrProgress = Math.round((progress.progress ?? 0) * 100);
        this.ocrStatus = this.thaiStatus(progress.status);
      });

      if (!text) {
        this.ocrError = 'ไม่พบข้อความในภาพนี้ ลองเปลี่ยนภาษา OCR หรือใช้รูปที่ชัดขึ้น';
        return;
      }

      this.sourceText = text;
      this.currentText = text;
      this.isTranslated = false;
      this.showTranslation = true;
      void this.translateImageText(text);
    } catch {
      this.ocrError =
        'อ่านข้อความไม่สำเร็จ – ครั้งแรกต้องมีอินเทอร์เน็ตเพื่อโหลดโมเดล OCR และรูปภาพต้องอนุญาต CORS';
    } finally {
      this.isOcrRunning = false;
      this.ocrStatus = '';
    }
  }

  async copyTranslation(): Promise<void> {
    if (!this.currentText) return;
    try {
      await navigator.clipboard.writeText(this.currentText);
    } catch {
      // Clipboard may be unavailable (e.g. non-secure context) – ignore silently.
    }
  }

  async copyImageTranslation(): Promise<void> {
    if (!this.imageTranslation) return;
    try {
      await navigator.clipboard.writeText(this.imageTranslation);
    } catch {
      // Clipboard may be unavailable – ignore silently.
    }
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

  // Translate the OCR result into Thai, using the language selected for OCR as the source.
  private async translateImageText(text: string): Promise<void> {
    const requestId = ++this.translationRequestId;
    this.isTranslatingImage = true;
    this.imageTranslation = '';
    this.imageTranslationError = '';

    try {
      const source = this.ocrToTranslationLang(this.ocrLang);
      this.imageTranslationSource = source;
      const result = await this.translationSvc.translateText(text, {
        source,
        target: 'th',
      });
      if (requestId !== this.translationRequestId) return;

      if (result.startsWith('ไม่สามารถแปลอัตโนมัติได้')) {
        this.imageTranslationError = 'แปลเป็นไทยไม่สำเร็จ – ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่';
      } else {
        this.imageTranslation = result;
      }
    } catch {
      if (requestId === this.translationRequestId) {
        this.imageTranslationError = 'แปลเป็นไทยไม่สำเร็จ กรุณาลองใหม่';
      }
    } finally {
      if (requestId === this.translationRequestId) {
        this.isTranslatingImage = false;
      }
    }
  }

  private ocrToTranslationLang(ocrLang: string): string {
    if (ocrLang.startsWith('jpn')) return 'ja';
    if (ocrLang.startsWith('tha')) return 'th';
    if (ocrLang.startsWith('eng')) return 'en';
    if (ocrLang.startsWith('chi')) return 'zh-CN';
    if (ocrLang.startsWith('kor')) return 'ko';
    return 'auto';
  }

  // Tesseract reads raster images only, so convert the displayed image to PNG first.
  private async rasterizePage(): Promise<string | null> {
    const img = this.pageImgRef?.nativeElement;
    if (!img) return null;

    if (!img.complete) {
      try {
        await img.decode();
      } catch {
        return null;
      }
    }
    if (!img.naturalWidth) return null;

    // Same-origin or CORS-enabled images can be drawn directly.
    const drawn = this.drawToDataUrl(img);
    if (drawn) return drawn;

    // Tainted canvas: try fetching the bytes (works if the server sends CORS headers).
    const fetched = await this.fetchAsDataUrl(img.src);
    if (fetched) return fetched;

    // Last resort: let an image proxy fetch it and serve it with CORS enabled.
    return this.loadViaProxy(img.src);
  }

  private drawToDataUrl(img: HTMLImageElement): string | null {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const context = canvas.getContext('2d');
    if (!context) return null;

    try {
      context.drawImage(img, 0, 0);
      return canvas.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  private async fetchAsDataUrl(url: string): Promise<string | null> {
    try {
      const response = await fetch(url, { mode: 'cors' });
      if (!response.ok) return null;
      const blob = await response.blob();
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  }

  private async loadViaProxy(url: string): Promise<string | null> {
    if (/^data:/i.test(url)) return null;

    try {
      const withoutProtocol = url.replace(/^https?:\/\//i, '');
      const proxyUrl = `https://images.weserv.nl/?url=${encodeURIComponent(withoutProtocol)}&output=png`;

      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.src = proxyUrl;
      await image.decode();

      return this.drawToDataUrl(image) ?? (await this.fetchAsDataUrl(proxyUrl));
    } catch {
      return null;
    }
  }
}
