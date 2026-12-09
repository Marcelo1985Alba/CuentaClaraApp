export const navigation = [
  {
    // Liquidaciones de procesadoras de pago (SPEC 03, P1): primera sección del menú.
    text: $localize`Liquidaciones`,
    icon: 'money',
    path: '',
    items: [
      {
        text: $localize`Importar`,
        path: '/liquidaciones/importar',
      },
      {
        text: $localize`Historial`,
        path: '/liquidaciones/historial',
      },
      {
        text: $localize`Plan de cuentas`,
        path: '/liquidaciones/plan-cuentas',
      },
    ],
  },
  {
    text: $localize`Administración`,
    icon: 'group',
    path: '',
    items: [
      {
        text: $localize`Roles`,
        path: '/admin-role-list',
      },
      {
        text: $localize`Usuarios`,
        path: '/admin-users-list',
      },
      {
        text: $localize`Detalles del contacto`,
        path: '/admin-user-details',
      },
    ],
  },
  {
    text: $localize`CRM`,
    icon: 'user',
    path: '',
    items: [
      {
        text: $localize`Lista de contactos`,
        path: '/crm-contact-list',
      },
      {
        text: $localize`Detalles del contacto`,
        path: '/crm-contact-details',
      },
    ],
  },
  {
    text: $localize`Planificación`,
    icon: 'event',
    path: '',
    items: [
      {
        text: $localize`Lista de tareas`,
        path: '/planning-task-list',
      },
      {
        text: $localize`Detalles de la tarea`,
        path: '/planning-task-details',
      },
      {
        text: $localize`Calendario`,
        path: '/planning-scheduler',
      },
    ],
  },
  {
    text: $localize`Analítica`,
    icon: 'chart',
    path: '',
    items: [
      {
        text: $localize`Tablero`,
        path: '/analytics-dashboard',
      },
      {
        text: $localize`Informe de ventas`,
        path: '/analytics-sales-report',
      },
      {
        text: $localize`Geografía`,
        path: '/analytics-geography',
      },
    ],
  },
  {
    text: $localize`Autenticación`,
    icon: 'card',
    path: '',
    items: [
      {
        text: $localize`Iniciar sesión`,
        path: '/sign-in-form',
      },
      {
        text: $localize`Crear una cuenta`,
        path: '/sign-up-form',
      },
      {
        text: $localize`Restablecer contraseña`,
        path: '/reset-password-form',
      }
    ],
  },
  {
    text: $localize`General`,
    icon: 'box',
    path: '',
    items: [
      {
        text: $localize`Perfil de usuario`,
        path: '/user-profile',
      },
    ]
  }
];
