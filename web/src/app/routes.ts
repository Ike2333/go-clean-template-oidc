import type { Message } from '../i18n';
import { createElement } from 'react';
import type { ComponentType } from 'react';
import type { SvgIconProps } from '@mui/material/SvgIcon';
import SpaceDashboardOutlined from '@mui/icons-material/SpaceDashboardOutlined';
import PersonOutlineRounded from '@mui/icons-material/PersonOutlineRounded';
import BusinessOutlined from '@mui/icons-material/BusinessOutlined';
import AdminPanelSettingsOutlined from '@mui/icons-material/AdminPanelSettingsOutlined';
import ApartmentOutlined from '@mui/icons-material/ApartmentOutlined';
import GroupsOutlined from '@mui/icons-material/GroupsOutlined';
import PeopleAltOutlined from '@mui/icons-material/PeopleAltOutlined';
import PaletteOutlined from '@mui/icons-material/PaletteOutlined';
import DnsOutlined from '@mui/icons-material/DnsOutlined';
import HistoryRounded from '@mui/icons-material/HistoryRounded';
import BadgeOutlined from '@mui/icons-material/BadgeOutlined';
import KeyOutlined from '@mui/icons-material/KeyOutlined';
import TaskAltRounded from '@mui/icons-material/TaskAltRounded';
import TranslateRounded from '@mui/icons-material/TranslateRounded';
import { PERMISSIONS } from '../lib/permissions';

export interface ConsoleRoute {
  path: string;
  aliases?: readonly string[];
  label: Message;
  icon: ComponentType<SvgIconProps>;
  section: Message;
  description: Message;
  permission?: string | readonly string[];
  load: () => Promise<{ default: ComponentType }>;
}

export interface PublicRoute {
  path: string;
  aliases?: readonly string[];
  load: () => Promise<{ default: ComponentType }>;
}

/**
 * Single registry for console feature routes, navigation, page search and aliases.
 * Removing a feature folder under `src/features/` and its entry here automatically
 * removes its route, sidebar entry, quick-link menus and aliases without breaking the app.
 */
export const consoleRoutes: ConsoleRoute[] = [
  {
    path: '/',
    aliases: ['/monitor'],
    label: '仪表盘',
    icon: SpaceDashboardOutlined,
    section: '工作台',
    description: '查看获授权的运行指标与访客趋势',
    load: () => import('../features/monitor/monitor-page'),
  },
  {
    path: '/tasks',
    label: '我的任务',
    icon: TaskAltRounded,
    section: '工作台',
    description: '创建个人任务，跟进执行进度',
    permission: [PERMISSIONS.taskList, PERMISSIONS.taskAdd, PERMISSIONS.taskDetail, PERMISSIONS.taskModify, PERMISSIONS.taskTransition, PERMISSIONS.taskRemove],
    load: () => import('../features/tasks/task-page'),
  },
  {
    path: '/translation',
    label: '文本翻译',
    icon: TranslateRounded,
    section: '工作台',
    description: '翻译文本与查看个人翻译历史',
    permission: [PERMISSIONS.translate, PERMISSIONS.translationHistory],
    load: () => import('../features/translation/translation-page'),
  },
  {
    path: '/profile',
    aliases: ['/settings'],
    label: '个人资料',
    icon: PersonOutlineRounded,
    section: '工作台',
    description: '编辑昵称、邮箱、头像与登录密码',
    load: () => import('../features/profile/profile-page'),
  },
  {
    path: '/organization',
    label: '组织信息',
    icon: BusinessOutlined,
    section: '工作台',
    description: '查看并维护当前组织的名称、Logo 与简介',
    load: () => import('../features/organization-info/organization-info-page'),
  },
  {
    path: '/organizations',
    label: '组织管理',
    icon: ApartmentOutlined,
    section: '访问控制',
    description: '维护组织树结构、名称与启停状态',
    permission: PERMISSIONS.organizationQuery,
    load: () => import('../features/organizations/organization-page'),
  },
  {
    path: '/permissions',
    label: '权限列表',
    icon: AdminPanelSettingsOutlined,
    section: '访问控制',
    description: '查看 API 权限并调整访问范围',
    permission: PERMISSIONS.permissionQuery,
    load: () => import('../features/permissions/permission-page'),
  },
  {
    path: '/roles',
    label: '角色管理',
    icon: GroupsOutlined,
    section: '访问控制',
    description: '维护组织内角色、权限绑定与启用状态',
    permission: PERMISSIONS.roleQuery,
    load: () => import('../features/roles/role-page'),
  },
  {
    path: '/users',
    label: '用户管理',
    icon: PeopleAltOutlined,
    section: '访问控制',
    description: '分配用户组织成员关系与当前域内的角色',
    permission: PERMISSIONS.userQuery,
    load: () => import('../features/users/user-page'),
  },
  {
    path: '/oidc-providers',
    label: 'OIDC 身份提供方',
    icon: BadgeOutlined,
    section: '访问控制',
    description: '配置用于登录本平台的第三方身份服务',
    permission: PERMISSIONS.oidcProviderQuery,
    load: () => import('../features/federation/provider-page'),
  },
  {
    path: '/oidc-clients',
    label: 'OIDC 接入方',
    icon: KeyOutlined,
    section: '访问控制',
    description: '管理第三方应用的客户端密钥和登录回调地址',
    permission: PERMISSIONS.oidcClientQuery,
    load: () => import('../features/oidc/client-page'),
  },
  {
    path: '/appearance',
    aliases: ['/settings/appearance'],
    label: '外观',
    icon: PaletteOutlined,
    section: '设置',
    description: '切换主题、明暗模式与页面密度',
    load: () => import('../features/appearance/appearance-page'),
  },
  {
    path: '/login-logs',
    label: '登录日志',
    icon: HistoryRounded,
    section: '系统',
    description: '查询用户通过密码、OIDC 或 refresh_token 进入系统的时间与来源',
    permission: PERMISSIONS.loginLogQuery,
    load: () => import('../features/login-logs/login-log-page'),
  },
  {
    path: '/api-status',
    label: 'API 状态',
    icon: DnsOutlined,
    section: '系统',
    description: '查看控制台接入的 API',
    load: () => import('../features/api-status/api-status-page'),
  },
];

/**
 * Single registry for public feature routes (e.g. login / register).
 * Removing `src/features/auth/` and these entries leaves the rest of the console
 * functional with a built-in unauthenticated fallback in ProtectedRoute.
 */
export const publicRoutes: PublicRoute[] = [
  { path: '/oidc/callback/:providerId', load: () => import('../features/auth/provider-callback') },
  { path: '/oidc/login', load: () => import('../features/oidc/oidc-page') },
  { path: '/oidc/consent', load: () => import('../features/oidc/oidc-page') },
  { path: '/oidc/logout', load: () => import('../features/oidc/logout-page') },
  {
    path: '/login',
    load: () =>
      import('../features/auth/auth-page').then(({ default: AuthPage }) => ({
        default: function LoginRoute() {
          return createElement(AuthPage, { key: 'login', mode: 'login' });
        },
      })),
  },
  {
    path: '/register',
    load: () =>
      import('../features/auth/auth-page').then(({ default: AuthPage }) => ({
        default: function RegisterRoute() {
          return createElement(AuthPage, { key: 'register', mode: 'register' });
        },
      })),
  },
];
