import { CommonModule } from '@angular/common';
import {
  Component, ElementRef, EventEmitter, Input, NgModule, OnInit,
  Output,
} from '@angular/core';
import { DomSanitizer, SafeStyle } from '@angular/platform-browser';
import { DxFileUploaderModule } from 'devextreme-angular/ui/file-uploader';
import { avisar } from 'src/app/core/avisos/avisos';
import { environment } from 'src/environments/environment';
import { AnalyticsService } from 'src/app/core/analytics/analytics.service';

@Component({
  selector: 'form-photo',
  templateUrl: './form-photo.component.html',
  styleUrls: ['./form-photo.component.scss'],
})
export class FormPhotoComponent implements OnInit {
  @Input() link!: string;
  @Output() linkChange = new EventEmitter<string>(); // el valor saliente (cuando cambia)

  @Input() editable = false;

  @Input() size = 124;

  @Input() uploadUrl = `${environment.apiUrl}/api/Upload/image/users`;

  /** Sin foto, estas letras en un círculo esmeralda, como `user-avatar` (SPEC 11, Mi cuenta). Vacío: el fondo solo. */
  @Input() iniciales = '';

  /** La subida (SPEC 13, B2): `inicio`, `ok` o `error`. "Cambiar foto" muestra con esto su estado. */
  @Output() subida = new EventEmitter<'inicio' | 'ok' | 'error'>();

  imageUrl: SafeStyle;


  hostRef = this.elRef.nativeElement;


  constructor(private elRef:ElementRef, private sanitizer: DomSanitizer, private analytics: AnalyticsService) {}

  ngOnInit() {
    if (this.link) { // verifica que no sea null, undefined ni ''
      this.imageUrl = this.sanitizer.bypassSecurityTrustStyle(`url('${this.link}')`);
    } else {
      // Opcional: define un valor por defecto o maneja el caso donde no hay imagen
      this.imageUrl = ''; // o podrías poner una imagen por defecto
    }
  }
  /**
   * La subida es un XHR propio de DevExtreme (no pasa por HttpClient ni por el AuthInterceptor): sin
   * withCredentials no viaja la cookie AuthToken y la API (Upload, [Authorize]) responde 401.
   */
  onBeforeSend(e: { request: XMLHttpRequest }): void {
    e.request.withCredentials = true;
  }

  onUploadStarted(): void {
    this.subida.emit('inicio');
  }

  onUploaded(e: any): void {
    const response = e.request.response;
    //verificr si la respuesta es correcta
    if (e.request.status === 200) {
      this.analytics.track('photo_upload', { result: 'ok' });
      this.link = response.body.imageUrl;
      this.imageUrl = this.sanitizer.bypassSecurityTrustStyle(`url('${this.link}')`);
      this.updateLink(this.link); // emite el nuevo valor
      this.subida.emit('ok');
    }
    else {
      // Manejar el error de carga aquí
      this.analytics.track('photo_upload', { result: 'error', reason: 'server' });
      console.error('Error uploading file:', e.request.statusText);
      this.subida.emit('error');
      avisar($localize`Error al subir el archivo`, 'error');
    }
  }

  // Error de red o respuesta de error del servidor (status 0 = sin red).
  onUploadError(e: { request?: XMLHttpRequest }): void {
    const status = e.request?.status ?? 0;
    this.analytics.track('photo_upload', { result: 'error', reason: status === 0 ? 'network' : 'server' });
    this.subida.emit('error');
    avisar($localize`Error al subir el archivo`, 'error');
  }

  updateLink(newUrl: string) {
    this.link = newUrl;
    this.linkChange.emit(newUrl);
  }
}

@NgModule({
  imports: [
    DxFileUploaderModule,
    CommonModule
  ],
  declarations: [FormPhotoComponent],
  exports: [FormPhotoComponent],
})
export class FormPhotoModule { }
