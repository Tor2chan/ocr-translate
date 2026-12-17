import { Component, ElementRef, EventEmitter, HostListener, Input, OnInit, Output, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';

export interface CropResult {
  dataUrl: string;
  rect: { x: number; y: number; width: number; height: number };
}

interface Selection {
  x: number;
  y: number;
  width: number;
  height: number;
}

@Component({
  selector: 'app-crop-dialog',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './crop-dialog.component.html',
  styleUrls: ['./crop-dialog.component.scss'],
})
export class CropDialogComponent implements OnInit {
  @Input() initialImage = '';
  @Output() closed = new EventEmitter<void>();
  @Output() cropped = new EventEmitter<CropResult>();

  @ViewChild('stage') stageRef?: ElementRef<HTMLElement>;
  @ViewChild('sourceImage') imageRef?: ElementRef<HTMLImageElement>;
  @ViewChild('fileInput') fileInputRef?: ElementRef<HTMLInputElement>;

  imageUrl = '';
  error = '';
  selection: Selection = { x: 0, y: 0, width: 0, height: 0 };

  private dragStart: { x: number; y: number } | null = null;

  ngOnInit(): void {
    if (this.initialImage) this.setImage(this.initialImage);
  }

  get hasSelection(): boolean {
    return this.selection.width >= 8 && this.selection.height >= 8;
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.close();
  }

  @HostListener('document:paste', ['$event'])
  onPaste(event: ClipboardEvent): void {
    const items = event.clipboardData?.items;
    if (!items) return;

    for (const item of Array.from(items)) {
      if (!item.type.startsWith('image/')) continue;
      const file = item.getAsFile();
      if (file) {
        this.readFile(file);
        event.preventDefault();
      }
      return;
    }
  }

  close(): void {
    this.closed.emit();
  }

  openFilePicker(): void {
    this.fileInputRef?.nativeElement.click();
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) this.readFile(file);
    input.value = '';
  }

  async pasteFromClipboard(): Promise<void> {
    this.error = '';
    if (!navigator.clipboard?.read) {
      this.error = 'เบราว์เซอร์นี้ไม่อนุญาตให้อ่านคลิปบอร์ด – ลองกด Ctrl+V แทน';
      return;
    }

    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imageType = item.types.find((type) => type.startsWith('image/'));
        if (!imageType) continue;
        const blob = await item.getType(imageType);
        this.readFile(new File([blob], 'paste.png', { type: imageType }));
        return;
      }
      this.error = 'ไม่พบรูปภาพในคลิปบอร์ด';
    } catch {
      this.error = 'เบราว์เซอร์ไม่อนุญาตให้อ่านคลิปบอร์ด – ลองกด Ctrl+V แทน';
    }
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    const file = event.dataTransfer?.files?.[0];
    if (file?.type.startsWith('image/')) {
      this.readFile(file);
    } else {
      this.error = 'วางได้เฉพาะไฟล์รูปภาพ';
    }
  }

  async captureScreen(): Promise<void> {
    this.error = '';

    // Desktop app: full-screen snip overlay (like the Windows Snipping Tool).
    if (window.desktop?.captureScreen) {
      try {
        const result = await window.desktop.captureScreen();
        if (!result) {
          this.error = 'ยกเลิกการแคปหน้าจอ';
          return;
        }

        const width = Math.min(380, window.innerWidth - 48);
        this.cropped.emit({
          dataUrl: result.dataUrl,
          rect: { x: (window.innerWidth - width) / 2, y: 88, width, height: 0 },
        });
      } catch {
        this.error = 'แคปหน้าจอไม่สำเร็จ';
      }
      return;
    }

    // Web app: the browser requires the user to pick a screen or window first.
    if (!navigator.mediaDevices?.getDisplayMedia) {
      this.error = 'เบราว์เซอร์นี้ไม่รองรับการแคปหน้าจอ';
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const video = document.createElement('video');
      video.srcObject = stream;
      await video.play();
      await new Promise((resolve) => setTimeout(resolve, 150));

      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext('2d')?.drawImage(video, 0, 0);

      stream.getTracks().forEach((track) => track.stop());
      this.setImage(canvas.toDataURL('image/png'));
    } catch {
      this.error = 'ไม่ได้อนุญาตให้แคปหน้าจอ (หรือถูกยกเลิก)';
    }
  }

  resetImage(): void {
    this.imageUrl = '';
    this.selection = { x: 0, y: 0, width: 0, height: 0 };
    this.dragStart = null;
  }

  startDrag(event: PointerEvent): void {
    if (!this.imageUrl) return;
    event.preventDefault();
    (event.target as Element).setPointerCapture?.(event.pointerId);

    const point = this.toStagePoint(event);
    this.dragStart = point;
    this.selection = { x: point.x, y: point.y, width: 0, height: 0 };
  }

  moveDrag(event: PointerEvent): void {
    if (!this.dragStart) return;
    const point = this.toStagePoint(event);
    this.selection = {
      x: Math.min(point.x, this.dragStart.x),
      y: Math.min(point.y, this.dragStart.y),
      width: Math.abs(point.x - this.dragStart.x),
      height: Math.abs(point.y - this.dragStart.y),
    };
  }

  endDrag(): void {
    this.dragStart = null;
  }

  crop(): void {
    const image = this.imageRef?.nativeElement;
    const stage = this.stageRef?.nativeElement;
    if (!image || !stage || !this.hasSelection) return;

    const stageRect = stage.getBoundingClientRect();
    const scaleX = image.naturalWidth / image.clientWidth;
    const scaleY = image.naturalHeight / image.clientHeight;

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(this.selection.width * scaleX);
    canvas.height = Math.round(this.selection.height * scaleY);

    const context = canvas.getContext('2d');
    if (!context) {
      this.error = 'ไม่สามารถครอปรูปได้';
      return;
    }

    try {
      context.drawImage(
        image,
        this.selection.x * scaleX,
        this.selection.y * scaleY,
        canvas.width,
        canvas.height,
        0,
        0,
        canvas.width,
        canvas.height
      );

      this.cropped.emit({
        dataUrl: canvas.toDataURL('image/png'),
        rect: {
          x: stageRect.left + this.selection.x,
          y: stageRect.top + this.selection.y,
          width: this.selection.width,
          height: this.selection.height,
        },
      });
      this.resetImage();
    } catch {
      this.error = 'ไม่สามารถอ่านรูปนี้ได้ (CORS) – ลองอัปโหลดหรือวางรูปแทน';
    }
  }

  private readFile(file: File): void {
    const reader = new FileReader();
    reader.onload = () => this.setImage(String(reader.result ?? ''));
    reader.readAsDataURL(file);
  }

  private setImage(url: string): void {
    this.imageUrl = url;
    this.error = '';
    this.selection = { x: 0, y: 0, width: 0, height: 0 };
    this.dragStart = null;
  }

  private toStagePoint(event: PointerEvent): { x: number; y: number } {
    const rect = this.stageRef!.nativeElement.getBoundingClientRect();
    return {
      x: Math.min(Math.max(event.clientX - rect.left, 0), rect.width),
      y: Math.min(Math.max(event.clientY - rect.top, 0), rect.height),
    };
  }
}
