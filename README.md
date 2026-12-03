# 田间巡检记录助手

农技员在田间进行作物长势巡检、病虫害调查和农事记录，支持离线拍摄、GPS定位标记和恢复草稿，返回工作站后同步上传巡检成果。

界面使用 Vue 3 + Vite + TypeScript。业务数据由
`frontend/src/data/` 下的本地数据层提供：首次打开用示例数据播种，之后的登记、筛选与状态流转
结果都持久化在浏览器 `localStorage` 里，刷新或重开浏览器都还在。dev server 已关掉自动打开页面，
启动后按终端打印的地址手工打开。

## 目录结构

```text
.
├── frontend/                 Vue 3 + Vite + TypeScript 前端（唯一运行单元）
│   ├── src/views/WorkbenchView.vue|tsx  全部模块共享工作台
│   ├── src/domain/           每个模块独立数据计算与状态逻辑
│   ├── src/api/local-service.ts   本地数据服务：列表、筛选、动作流转、导出
│   ├── src/data/             模块元数据 / 示例数据 / localStorage 持久化
│   └── vite.config.ts        dev server 配置（open: false，无 /api 代理）
├── .gitignore
└── docker-compose.yml
```

## 启动

```bash
cd frontend
npm ci
npm run dev
```

前端默认监听 `http://127.0.0.1:5173/`，dev server 不会自动打开浏览器，需要自己访问。

生产构建：

```bash
cd frontend
npm run build
```

## 业务模块

| 模块 | 目录 | 业务对象 | 主要字段 |
| --- | --- | --- | --- |
| 地块档案 | `plot` | 地块 | 地块编号、种植作物、播种日期 |
| 田间巡检 | `inspection` | 巡检记录 | 巡检日期、作物阶段、长势评分 |
| 病虫害记录 | `pest` | 虫害记录 | 发现日期、病虫种类、发生程度 |
| 植保措施 | `treatment` | 防治记录 | 药剂名称、施药用量、施用日期 |
| 施肥管理 | `fertilizer` | 施肥记录 | 肥料名称、施肥方式、用量公斤 |
| 灌溉记录 | `irrigation` | 浇灌记录 | 灌溉方式、水量立方、灌溉日期 |
| 生长监测 | `growth` | 监测数据 | 株高厘米、叶片数量、果穗状态 |
| 播种记录 | `sowing` | 播种档案 | 种子品种、播种方式、播种密度 |
| 土壤检测 | `soil` | 检测报告 | 取样地点、pH值、有机质 |
| 收割测产 | `harvest` | 测产记录 | 地块编号、理论亩产、实际亩产 |
| 离线草稿 | `draft` | 草稿箱 | 草稿类型、创建时间、最后编辑 |
| 同步队列 | `sync_queue` | 待同步 | 记录类型、数据大小、创建时间 |
| 设备管理 | `equipment` | 设备档案 | 设备名称、设备型号、购置日期 |
| 任务派发 | `task_assign` | 巡检任务 | 任务内容、执行人员、截止日期 |
| GPS标点 | `marker` | 坐标标记 | 经度坐标、纬度坐标、标记描述 |
| 影像相册 | `photo_album` | 照片记录 | 拍摄时间、拍摄地点、影像描述 |
| 总结报告 | `report` | 巡检报告 | 报告周期、覆盖地块、问题汇总 |
| 离线缓存 | `offline_cache` | 缓存数据 | 数据模块、缓存时间、数据大小 |

## 现场照片领用凭据

`影像相册` 与 `田间巡检` 已增加独立的照片领用台账（`field-patrol:photo-claims`），用于处理同名照片、跨页面领用和巡检签收责任：

- 照片身份由 `文件名 + 拍摄者 + 点位编号/名称 + 采集时刻 + 拍摄凭据` 共同确定；文件名相同也会保留为多笔独立提交。
- 手机端可登记照片并执行「手机领用」，生成 `手机已放行` 凭据；田间巡检确认页可选择待签巡检和确认点位，生成 `已确认` 巡检回执。
- 唯一约束范围是 `拍摄凭据 + 点位`：同一点位只能有一份有效确认；同一照片换到另一个巡检点时使用新范围重新确认。
- 没有领用权限的人员（可在面板右上角切换到 `赵六` 验证）只能看到本人尚待交接的照片，不能放行、确认或签收。
- `手机已放行` 但巡检尚无回执时，重开页面后可「继续确认回执」；若核对后确认没有形成有效领用，可两步操作「查明领用未发生」。
- 巡检签收会检查关联上传回执、未闭合领用和重复确认；待认领/未闭合影像不会把巡检标记为已完成带图巡检。同点位后到影像会列出接收责任人，并可跳回影像相册定位。
- 打开 `/photo_album`（或点击导航中的「手机照片领用」，`/photo-claim` 会重定向到该页）会首次载入「同名交错演练」；也可点击面板中的「载入同名交错演练」重建题述场景，或「清空领用台账」回到空白状态。`/desk/index.html` 已增加手机照片领用入口。

核心实现：

```text
frontend/src/domain/photo-claim.ts          领用台账、权限、唯一性和签收规则
frontend/src/domain/photo-claim-scenario.ts 同名两提交 + 同凭据两次领用演练
frontend/src/data/photo-claim-store.ts      localStorage / 内存存储
frontend/src/api/photo-claim-service.ts     面板与巡检签收调用的服务
frontend/src/components/PhotoClaimPanel.vue  影像相册中的手机传图、领用和流水
frontend/src/components/InspectionPhotoReceiptPanel.vue 巡检签收凭据核对
```

规则与界面交错流程测试：

```bash
cd frontend
npm test -- photo-claim
```

## 约定

- 所有模块共享 `frontend/src/views/WorkbenchView.vue|tsx`，读写统一走
  `frontend/src/api/local-service.ts`。
- 字段、状态、动作与流转目标集中在 `frontend/src/data/modules.ts`；示例数据在
  `frontend/src/data/seed.ts`。
- 状态流转由 `local-service.ts` 统一落盘，模块级字段校验和动作规则在
  `frontend/src/domain/<模块>.ts`，共享页面不写业务判断。
- 想回到初始数据：清掉浏览器里 `field-patrol:entries` 这一项，或调用 `resetModule(模块)`。

## 工作台使用

移动入口 /desk/index.html。使用 HTTPS 或 localhost 首次在线打开。草稿存于 localStorage，确认的日志存于 IndexedDB。支持定位、离线重开及 JSON 导出，数据按设备及站点保留。
