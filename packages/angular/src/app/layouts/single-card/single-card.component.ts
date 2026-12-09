import { Component, NgModule, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { DxScrollViewModule } from 'devextreme-angular/ui/scroll-view';
import { CardAuthModule } from '../../components/library/card-auth/card-auth.component';
import { LanguageSwitcherModule } from '../../components/utils/language-switcher/language-switcher.component';
import { LogoModule } from '../../components/utils/logo/logo.component';
import { ConsentService } from '../../core/consent/consent.service';

@Component({
  selector: 'app-single-card',
  templateUrl: './single-card.component.html',
  styleUrls: ['./single-card.component.scss'],
})
export class SingleCardComponent {
  @Input()
  title!: string;

  @Input()
  description!: string;

  constructor(private consent: ConsentService) { }

  openCookiePreferences(): void {
    this.consent.openPreferences();
  }
}

@NgModule({
  imports: [CommonModule, RouterModule, DxScrollViewModule, CardAuthModule, LanguageSwitcherModule, LogoModule],
  exports: [SingleCardComponent],
  declarations: [SingleCardComponent],
})
export class SingleCardModule {

}
