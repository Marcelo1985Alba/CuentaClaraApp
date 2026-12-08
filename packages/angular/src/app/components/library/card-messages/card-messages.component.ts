import { CommonModule } from '@angular/common';
import {
  AfterViewInit, Component, ElementRef, Input, NgModule, NgZone, OnDestroy,
} from '@angular/core';
import {
  DxTextAreaModule,
  DxTextBoxModule,
  DxButtonModule,
  DxToolbarModule,
  DxFileUploaderModule,
  DxValidationGroupModule,
  DxValidatorModule,
} from 'devextreme-angular';
import { Message, Messages } from 'src/app/types/messages';
import { UserAvatarModule } from 'src/app/components/library/user-avatar/user-avatar.component';

import { listStagger, whenVisible } from 'src/app/core/motion/animations';

@Component({
  selector: 'card-messages',
  templateUrl: './card-messages.component.html',
  styleUrls: ['./card-messages.component.scss'],
  animations: [listStagger],
})
export class CardMessagesComponent implements AfterViewInit, OnDestroy {
  @Input() user: string;

  @Input() items: Messages;

  messageTitle = '';

  messageText = '';

  sendText = $localize`Enviar`;

  /** Los ítems se pintan cuando la lista se ve (dx-tab-panel crea las pestañas ocultas): así se ve listStagger. */
  shown = false;

  private stopObserving?: () => void;

  constructor(private host: ElementRef<HTMLElement>, private zone: NgZone) {}

  ngAfterViewInit(): void {
    this.stopObserving = whenVisible(this.host.nativeElement, () => this.zone.run(() => { this.shown = true; }));
  }

  ngOnDestroy(): void {
    this.stopObserving?.();
  }

  getAvatarText(name: string) {
    return name.split(' ').map((name) => name[0]).join('');
  }

  getText(data: Message) {
    return data.text.replace('{username}',  data.manager !== this.items[0].manager ? this.items[0].manager : this.items[1].manager);
  }

  send = (e) => {
    if (!e.validationGroup.validate().isValid) {
      return;
    }

    const newMessage: Message = {
      subject: this.messageTitle,
      text: this.messageText,
      manager: this.user,
      date: new Date(),
    };

    this.items.push(newMessage);

    e.validationGroup.reset();
  };
}

@NgModule({
  imports: [
    DxTextAreaModule,
    DxTextBoxModule,
    DxToolbarModule,
    DxFileUploaderModule,
    DxButtonModule,
    DxValidationGroupModule,
    DxValidatorModule,
    UserAvatarModule,
    CommonModule,
  ],
  declarations: [CardMessagesComponent],
  exports: [CardMessagesComponent],
})
export class CardMessagesModule { }
