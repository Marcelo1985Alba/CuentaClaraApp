import { AdminRolesListComponent } from './pages/admin-roles-list/admin-roles-list.component';
import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';
import { BrowserModule } from '@angular/platform-browser';
import {
  LoginFormComponent,
  ResetPasswordFormComponent,
} from './components';
import { AuthGuardService } from './services';
import { RolGuardService } from './core/auth/rol.guard';
import { ROL_ADMIN } from './core/auth/roles';

import { SideNavOuterToolbarComponent, UnauthenticatedContentComponent } from './layouts';

import { AdminUsersListComponent } from './pages/admin-users-list/admin-users-list.component';
import { AdminClientesComponent } from './pages/admin-clientes/admin-clientes.component';
import { AdminRegistroComponent } from './pages/admin-registro/admin-registro.component';
import { CookiePolicyComponent } from './pages/cookie-policy/cookie-policy.component';
import { LiquidacionesImportarComponent } from './pages/liquidaciones-importar/liquidaciones-importar.component';
import { LiquidacionesHistorialComponent } from './pages/liquidaciones-historial/liquidaciones-historial.component';
import { PlanCuentasComponent } from './pages/plan-cuentas/plan-cuentas.component';
import { MiCuentaComponent } from './pages/mi-cuenta/mi-cuenta.component';

const routes: Routes = [
  {
    // Política de cookies (SPEC 02, P3): pública, sin guard y con layout propio.
    path: 'cookies',
    component: CookiePolicyComponent,
  },
  {
    path: 'auth',
    component: UnauthenticatedContentComponent,
    children: [
      {
        path: 'login',
        component: LoginFormComponent,
        canActivate: [AuthGuardService],
      },
      {
        // Informativa (SPEC 09, K3). create-account y change-password/:recoveryCode se quitaron: caen en el comodín.
        path: 'reset-password',
        component: ResetPasswordFormComponent,
        canActivate: [AuthGuardService],
      },
      {
        path: '**',
        redirectTo: 'login',
        pathMatch: 'full',
      },
    ]
  },
  {
    path: '',
    component: SideNavOuterToolbarComponent,
    children: [
      // Liquidaciones de procesadoras de pago (SPEC 03).
      {
        path: 'liquidaciones/importar',
        component: LiquidacionesImportarComponent,
        canActivate: [AuthGuardService],
      },
      {
        path: 'liquidaciones/historial',
        component: LiquidacionesHistorialComponent,
        canActivate: [AuthGuardService],
      },
      {
        path: 'liquidaciones/plan-cuentas',
        component: PlanCuentasComponent,
        canActivate: [AuthGuardService],
      },
      // Mi cuenta (SPEC 11, M1): cualquier rol, desde el menú de usuario (no está en el menú lateral).
      {
        path: 'mi-cuenta',
        component: MiCuentaComponent,
        canActivate: [AuthGuardService],
      },
      // Administración (SPEC 06, N5): solo Admin. La API también lo exige (B3).
      {
        // Clientes (SPEC 09, F1).
        path: 'admin-clientes',
        component: AdminClientesComponent,
        canActivate: [AuthGuardService, RolGuardService],
        data: { roles: [ROL_ADMIN] },
      },
      {
        path: 'admin-role-list',
        component: AdminRolesListComponent,
        canActivate: [AuthGuardService, RolGuardService],
        data: { roles: [ROL_ADMIN] },
      },
      {
        path: 'admin-users-list',
        component: AdminUsersListComponent,
        canActivate: [AuthGuardService, RolGuardService],
        data: { roles: [ROL_ADMIN] },
      },
      {
        // Registro de acciones (SPEC 09, R2): solo lectura.
        path: 'admin-registro',
        component: AdminRegistroComponent,
        canActivate: [AuthGuardService, RolGuardService],
        data: { roles: [ROL_ADMIN] },
      },
      // Pantalla inicial (SPEC 06, N4). Las rutas demo de la plantilla se cerraron (N3): cualquier otra ruta
      // cae acá.
      {
        path: '',
        redirectTo: 'liquidaciones/importar',
        pathMatch: 'full',
      },
      {
        path: '**',
        redirectTo: 'liquidaciones/importar',
      },
    ]
  },
];

@NgModule({
  imports: [
    // enableViewTransitions: el cambio de página se anima con la View Transitions API (SPEC 02, M5).
    RouterModule.forRoot(routes, { useHash: true, enableViewTransitions: true }),
    BrowserModule,
  ],
  providers: [AuthGuardService],
  exports: [RouterModule],
  declarations: [],
})
export class AppRoutingModule { }
