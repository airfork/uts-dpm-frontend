import { access } from '../ui/navbar/navigation';
import { Routes } from '@angular/router';
import { UsersComponent } from './users/users.component';
import { authChildGuard } from '../auth/auth.guard';
import { UsersListComponent } from './users-list/users-list.component';
import { GenerateTitle } from '../shared/title-helper';
import { UserDetailComponent } from './user-detail/user-detail.component';
import { PointBalancesComponent } from './point-balances/point-balances.component';
import { TransferComponent } from './transfer/transfer.component';

export const USERS_ROUTES: Routes = [
  {
    path: '',
    component: UsersComponent,
    canActivateChild: [authChildGuard],
    data: {
      allowedRoles: access.admin,
    },
    children: [
      {
        path: '',
        component: UsersListComponent,
        title: GenerateTitle('Users'),
        data: {
          allowedRoles: access.admin,
        },
      },
      {
        path: 'point-balances',
        component: PointBalancesComponent,
        title: GenerateTitle('Point balances'),
        runGuardsAndResolvers: 'paramsOrQueryParamsChange',
        data: { allowedRoles: access.adminJobs },
      },
      {
        path: ':id/reassign',
        component: TransferComponent,
        title: GenerateTitle('Reassign drivers'),
        runGuardsAndResolvers: 'paramsOrQueryParamsChange',
        data: { allowedRoles: access.transfer },
      },
      {
        path: ':id',
        component: UserDetailComponent,
        runGuardsAndResolvers: 'paramsOrQueryParamsChange',
        title: GenerateTitle('User Details'),
        data: {
          allowedRoles: access.admin,
        },
      },
    ],
  },
];
