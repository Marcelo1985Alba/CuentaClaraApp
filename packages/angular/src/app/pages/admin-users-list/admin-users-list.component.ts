import { Component, NgModule, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  DxButtonModule,
  DxDataGridModule,
  DxDataGridComponent,
  DxPopupComponent,
  DxPopupModule,
  DxToolbarModule,
  DxTabsModule,
} from 'devextreme-angular';
import { DxButtonTypes } from 'devextreme-angular/ui/button';
import { DxDataGridTypes } from 'devextreme-angular/ui/data-grid';
import { exportDataGrid as exportDataGridToPdf } from 'devextreme/pdf_exporter';
import { exportDataGrid as exportDataGridToXLSX } from 'devextreme/excel_exporter';
import { UsersService } from './users.service';
import DataSource from 'devextreme/data/data_source';
import { IUserDto } from 'src/app/core/models/user/user-dto';
import { IApiResponseData } from 'src/app/core/models/response/response';
import jsPDF from 'jspdf';
import { Workbook } from 'exceljs';
import { saveAs } from 'file-saver-es';
import { Router } from '@angular/router';
import { UserPanelEditModule } from 'src/app/components/library/user-panel-edit/user-panel-edit.component';
import { GridSkeletonModule } from 'src/app/components/utils/grid-skeleton/grid-skeleton.component';
import { MorphService } from 'src/app/core/motion/morph.service';

@Component({
  selector: 'app-admin-users',
  templateUrl: './admin-users.component.html',
  styleUrl: './admin-users.component.scss'
})
export class AdminUsersListComponent implements OnInit {

  @ViewChild(DxDataGridComponent, { static: true }) dataGrid: DxDataGridComponent;
  @ViewChild(DxPopupComponent, { static: true }) comingSoonPopup: DxPopupComponent;
  refresh: any;
  displayGrid: any;
  chooseColumnDataGrid: any;
  exportDataGridToXSLX: any;
  searchDataGrid: any;
  userId: string;
  isPanelOpened = false;
  isComingSoonOpened = false;
  // Skeleton (SPEC 02, M7): visible mientras el DataSource carga.
  loading = true;
  user: IUserDto;
  dataSource = this.createDataSource();

  datasource: IUserDto[];
  refreshText = $localize`Actualizar`;

  // La grilla genera las columnas desde el DTO: los encabezados se traducen acá (SPEC 02, I2).
  private readonly columnCaptions: Record<string, string> = {
    id: $localize`Id`,
    userName: $localize`Usuario`,
    email: $localize`Correo electrónico`,
    firstName: $localize`Nombre`,
    lastName: $localize`Apellido`,
    phoneNumber: $localize`Teléfono`,
    imageUrl: $localize`Imagen`,
    roles: $localize`Roles`,
  };

  constructor(private usersService : UsersService, private router: Router, private morph: MorphService) {

  }

  customizeColumns = (columns: DxDataGridTypes.Column[]) => {
    columns.forEach((column) => {
      const caption = column.dataField && this.columnCaptions[column.dataField];
      if (caption) {
        column.caption = caption;
      }
    });
  };

  ngOnInit(): void {
      this.refreshData();
    }

    refreshData= ()=>{
      this.dataSource = this.createDataSource();
    }

    // Morph (SPEC 02, M4 d): la fila se transforma en el panel de detalle.
    rowClick(e: DxDataGridTypes.RowClickEvent) {
      const user: IUserDto = e.data;
      const open = () => {
        this.user = user;
        this.userId = user.id;
        this.isPanelOpened = true;
      };

      if (this.isPanelOpened) {
        open();
        return;
      }
      this.morph.run(e.rowElement, open, () => document.querySelector('user-panel-edit .panel.open'));
    }

    onExporting(e) {
        if (e.format === 'pdf') {
          const doc = new jsPDF();
          exportDataGridToPdf({
            jsPDFDocument: doc,
            component: e.component,
          }).then(() => {
            doc.save('Users.pdf');
          });
        } else {
          const workbook = new Workbook();
          const worksheet = workbook.addWorksheet('Users');

          exportDataGridToXLSX({
            component: e.component,
            worksheet,
            autoFilterEnabled: true,
          }).then(() => {
            workbook.xlsx.writeBuffer().then((buffer) => {
              saveAs(new Blob([buffer], { type: 'application/octet-stream' }), 'Users.xlsx');
            });
          });
          e.cancel = true;
        }
    }

  // El alta de usuarios queda para otro spec: el botón se transforma en un aviso (SPEC 02, M4 c).
  addUser(e?: DxButtonTypes.ClickEvent) {
    this.morph.toPopup(e?.element, this.comingSoonPopup?.instance, () => {
      this.isComingSoonOpened = true;
    }, 'cc-coming-soon-popup');
  }

  onOpenedChange = (value: boolean) => {
    if (!value) {
      this.userId = null;
    }
  };

  onPinnedChange = () => {
    this.dataGrid.instance.updateDimensions();
  };

  private createDataSource() {
    return new DataSource<IUserDto[], string>({
      key: 'id',
      load: () => new Promise((resolve, reject) => {
        this.usersService.getUsers().subscribe({
            next: (data: IApiResponseData<IUserDto[]>) => resolve(data),
            error: ({message}) =>{
              reject(message)
              this.router.navigate(['/auth/login']);
            }
          })
      }),
      onLoadingChanged: (isLoading: boolean) => {
        this.loading = isLoading;
      },
    });
  }
}


@NgModule({
  imports:[
    CommonModule,
    DxToolbarModule,
    DxDataGridModule,
    DxTabsModule,
    DxButtonModule,
    DxPopupModule,
    GridSkeletonModule,
    UserPanelEditModule
],
  providers: [],
  exports: [],
  declarations: [AdminUsersListComponent],
})
export class AdminUsersListModule {}{
}
