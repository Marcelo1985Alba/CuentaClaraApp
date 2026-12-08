
import { Component, NgModule, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GridSkeletonModule } from 'src/app/components/utils/grid-skeleton/grid-skeleton.component';
import { error } from 'console';
import notify from 'devextreme/ui/notify';
import { DxToolbarModule } from 'devextreme-angular/ui/toolbar';
import { DxDataGridComponent, DxDataGridModule, DxDataGridTypes } from 'devextreme-angular/ui/data-grid';
import { DxButtonModule } from 'devextreme-angular/ui/button';
import { DxTabsModule } from 'devextreme-angular/ui/tabs';
import jsPDF from 'jspdf';
import { Workbook } from 'exceljs';
import { saveAs } from 'file-saver-es';
import { exportDataGrid as exportDataGridToPdf } from 'devextreme/pdf_exporter';
import { exportDataGrid as exportDataGridToXLSX } from 'devextreme/excel_exporter';
import { IRoleDTO } from 'src/app/core/models/role/role-dto';
import { RolesService } from './roles.service';
import DataSource from 'devextreme/data/data_source';
import { FormPopupComponent, FormPopupModule } from 'src/app/components';
import { DxButtonTypes } from 'devextreme-angular/ui/button';
import { MorphService } from 'src/app/core/motion/morph.service';
import { AnalyticsService } from 'src/app/core/analytics/analytics.service';
import { IApiResponseData } from 'src/app/core/models/response/response';
import { Router } from '@angular/router';
import { RoleNewFormComponent, RoleNewFormModule } from 'src/app/components/library/role-new-form/role-new-form.component';

@Component({
  selector: 'app-admin-roles-list',
  templateUrl: './admin-roles-list.component.html',
  styleUrl: './admin-roles-list.component.scss'
})
export class AdminRolesListComponent implements OnInit {
  @ViewChild(DxDataGridComponent, { static: true }) dataGrid: DxDataGridComponent;
  @ViewChild(RoleNewFormComponent, { static: false }) roleNewForm: RoleNewFormComponent;
  @ViewChild(FormPopupComponent, { static: true }) rolePopup: FormPopupComponent;
  rolesList: IRoleDTO[] = [];
  roles = new DataSource<IRoleDTO[], string>({
        key: 'id',
        load: () => new Promise((resolve, reject) => {
          this.roleService.getRoles().subscribe({
              next: (response: IApiResponseData<IRoleDTO[]>) => {
                this.rolesList = response.data;
                resolve(this.rolesList);
              },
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
  userId: string;
  isPanelOpened = false;
  isAddRolePopupOpened = false;
  // Skeleton (SPEC 02, M7): visible mientras el DataSource carga.
  loading = true;
  refreshText = $localize`Actualizar`;
  constructor(
    private roleService: RolesService,
    private router: Router,
    private morph: MorphService,
    private analytics: AnalyticsService,
  ) { }

  ngOnInit(): void {
    this.getRoles();
  }

  getRoles() {
    this.roles = new DataSource<IRoleDTO[], string>({
      key: 'id',
      load: () => new Promise((resolve, reject) => {
        this.roleService.getRoles().subscribe({
            next: (response: IApiResponseData<IRoleDTO[]>) => {
              this.rolesList = response.data;
              resolve(this.rolesList);
            },
            error: ({message}) =>{
              notify({message}, 'error', 4000);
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

  refreshData = ()=>{
    this.getRoles();
  }

  rowClick(e: DxDataGridTypes.RowClickEvent) {
    const { data } = e;

    this.userId = data.id;
    this.isPanelOpened = true;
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

  // Morph (SPEC 02, M4 b): el botón se transforma en el popup "Nuevo rol".
  addRole(e?: DxButtonTypes.ClickEvent) {
    this.morph.toPopup(e?.element, this.rolePopup?.popup?.instance, () => {
      this.isAddRolePopupOpened = true;
    }, 'cc-role-popup');
  }

  onClickSaveNewRole = () => {
    const { name, description} = this.roleNewForm.getNewRoleData();
    const newRole: IRoleDTO = { id: '', name, description };
    this.roleService.createRole(newRole).subscribe({
      next: (respose) => {
        this.analytics.track('role_create', { result: 'ok' });
        this.isAddRolePopupOpened = false;
        notify({
          message: $localize`Nuevo rol "${name}:nombre: ${description}:descripcion:" guardado`,
          position: { at: 'bottom center', my: 'bottom center' }
        },
        'success');
        this.rolesList.push(respose);
        this.roles.reload();
        }
      ,
      error: ({message}) => {
        this.analytics.track('role_create', { result: 'error' });
        notify({message}, 'error', 4000);
      }
    });

  };

  onNewRoleInvalid(brokenRules: readonly unknown[]) {
    this.analytics.trackValidation('role', brokenRules);
  }
}

@NgModule({
  imports: [
    CommonModule,
    GridSkeletonModule,
    DxToolbarModule,
    DxDataGridModule,
    DxTabsModule,
    DxButtonModule,
    FormPopupModule,
    RoleNewFormModule
],
  providers: [],
  exports: [],
  declarations: [AdminRolesListComponent],
})
export class AdminRolesListModule {}{
}
