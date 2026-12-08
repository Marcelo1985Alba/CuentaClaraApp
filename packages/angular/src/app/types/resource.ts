export const taskPanelItems: Array<{ text: string }> = [
  {
    text: $localize`Lista`,
  },
  {
    text: $localize`Tablero Kanban`,
  },
  {
    text: $localize`Gantt`,
  },
];

export type PanelItem = { text: string, value: string, key: number };

export type Dates = { startDate: string, endDate: string};

export const analyticsPanelItems: Array<PanelItem> = [
  {
    text: $localize`Semana`,
    value: '2020-01-24/2020-01-31',
    key: 1,
  }, {
    text: $localize`2 semanas`,
    value: '2020-01-14/2020-01-31',
    key: 2,
  }, {
    text: $localize`Mes`,
    value: '2020-01-01/2020-02-01',
    key: 3,
  }, {
    text: $localize`Año`,
    value: '2020-01-01/2021-01-01',
    key: 4,
  }, {
    text: $localize`Todo`,
    value: '2018-01-01/2022-01-01',
    key: 5,
  }];
