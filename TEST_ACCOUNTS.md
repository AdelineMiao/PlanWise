# PlanWise：一键生成 20 个 QA 测试账户

**这是手动运行的测试工具，不是网站公开功能。无需重新部署 Render。** 请先确认你的 PlanWise 使用 Stripe TEST MODE。建议针对单独的测试 Supabase 项目运行；如果选择现有 V2 的 Supabase 项目，下述虚拟账号会真实写入该项目，计入后台的用户总数、会员和测试支付统计（这不是实际用户增长或收入）。

默认批次 `demo-20`：

| 类型 | 数量 | 邮箱编号 |
|---|---:|---|
| Basic 免费 | 10 | 01–10 |
| Premium 每月订阅 | 6 | 11–16 |
| Lifetime 一次性 | 4 | 17–20 |

例如 `planwise-qa-demo-20-01@example.com`。域名是预留的示例域名，程序不调用真实邮件确认流程。账号通过 Supabase Auth 管理 API 创建并确认；每个账号独立生成随机密码。Stripe 使用现有测试价格和测试付款方式，生成真正的 **Stripe 测试记录**。仅经验证的付费对象才会同步会员资格到数据库。这个脚本直接测试服务端注册、计费、会员及后台数据，不会模拟网页注册或 Stripe Checkout 跳转流程。

## 1. 下载项目

在 GitHub 选择分支 `feature/test-account-seeder`，点击 Code > Download ZIP，解压。或者在自己的终端执行：

```bash
git clone --branch feature/test-account-seeder --single-branch https://github.com/AdelineMiao/PlanWise.git PlanWise-QA
cd PlanWise-QA/server
npm ci
```

如果下载的是 ZIP，请在终端进入解压后的 server 文件夹，再执行 `npm ci`。建议 Node 22 或更高版本。

## 2. 配置本地环境变量

复制 server/.env.example 到 server/.env（已有 .env 时不要覆盖）。从 Render 后端 Environment 或原有控制台复制以下值，**只能在你自己电脑的 server/.env 中保存，不要放入客户端、GitHub 或聊天中**。

```dotenv
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_SECRET_KEY=YOUR_SERVER_ONLY_SECRET
STRIPE_SECRET_KEY=sk_test_YOUR_TEST_KEY
STRIPE_PRICE_ID_MONTHLY=price_YOUR_MONTHLY_TEST_PRICE
STRIPE_PRICE_ID_LIFETIME=price_YOUR_LIFETIME_TEST_PRICE
ALLOW_LIVE_PAYMENTS=false
PLANWISE_ADMIN_USER_ID=YOUR_EXISTING_OWNER_UUID
```

也支持已有的 `SUPABASE_SERVICE_ROLE_KEY`。必须已经安装 001 cloud accounts 和 002 owner admin dashboard 迁移。程序会检查测试密钥、两个价格、数据库表及项目确认参数；如果是 live key 或 ALLOW_LIVE_PAYMENTS=true，立刻停止。

## 3. 先预览（没有外部请求）

在 server 文件夹运行：

```bash
node scripts/seed-test-accounts.js
```

会显示 20 个邮箱和会员类型，但不会修改 Supabase 或 Stripe。

## 4. 生成账号

把下面的 YOUR_PROJECT_REF 替换为 SUPABASE_URL 中 https:// 与 .supabase.co 之间的项目标识（注意不是管理员 User UID）。

```bash
node scripts/seed-test-accounts.js --apply --confirm-project YOUR_PROJECT_REF
```

等终端显示 Completed: 20 accounts。若中途出错，先解决错误，然后使用同一命令或同一批次重试。不要用新批次，否则会创建额外 20 个账号。程序会通过仅后台可设置的 QA 标记、Stripe 对象元数据、匹配邮箱和幂等请求键，复用同批次已验证的账号和计费记录；发现可能属于真实用户或存在多个不明对象时会停止。不要并行运行同一批次。不会自动恢复被取消或退款的订阅/订单。

想额外测试活跃和 AI 使用统计时：

```bash
node scripts/seed-test-accounts.js --apply --confirm-project YOUR_PROJECT_REF --with-activity
```

此选项仅为其中 16 个虚拟账号写入当日 UTC 的模拟活跃记录，并给其中 11 个账号写模拟 AI quota 次数（不消耗真实 AI API 请求）；已有当日记录不覆盖。不会制造注册前的历史留存，也不改变普通用户数据。模拟次数会占用这些测试账号当日额度。默认不插入这些模拟数据。

## 5. 登录与查看

每个测试账号的独立随机密码保存在你的电脑：

`~/.planwise-qa/YOUR_PROJECT_REF/demo-20.json`

在终端运行 `open ~/.planwise-qa/YOUR_PROJECT_REF/demo-20.json`（macOS），或用编辑器打开。文件权限 0600。不要上传到 GitHub，也不要分享这个文件。终端只显示邮箱、User UID、会员类型和 Stripe ID，不输出密码。

- 打开 PlanWise 前端，使用文件中的测试邮箱、密码登录，确认会员名与对应计划一致。
- 退出测试账号，用自己的管理员账号登录 /admin，刷新 Users、Overview、Payments、AI Usage。
- Users 搜索 `planwise-qa-demo-20` 可以定位这一批测试账号。
- 预期相对于运行前多 20 个账号，10 个 Basic、6 个 Premium、4 个 Lifetime；Stripe Test mode 有 6 个已付款订阅账单和 4 个成功的一次性付款（如果某条交易失败，命令终止，不报告成功）。
- 页面端的真正 Checkout 跳转、注册邮件和 webhook 仍需要通过正常用户流程另行测试。后台付款统计的直接来源是测试支付和账单，不是模拟字符串。
- 付费金额使用 Stripe 中已经配置好的两个测试 Price，不硬编码 $80 或其他金额。

## 6. 测试结束清理

如果用单独的 Supabase 测试项目，保留测试环境即可。若把数据写入当前 V2 项目，测试用户会计入现有统计，不能当成真实增长数据。

如需清理，请在 Stripe Test mode 中按上述 QA 邮箱/元数据逐一确认并取消这批虚拟账户的订阅；再在 Supabase Authentication > Users 筛选准确的批次邮箱，只删除该批 QA 用户。不要删除你的管理员或真实用户。Supabase 相关表的记录会随用户删除（外键 cascade）；Stripe 的测试交易历史可能仍然保留，不要为了清理测试数据影响正常 Stripe 业务。脚本不会自动删除或退款。

## 本地检查

```bash
npm test
node scripts/seed-test-accounts.js
```

本地单元测试模拟 Supabase/Stripe，真实外部账户和支付数据只有执行带 --apply 的命令后才会生成。任何错误都可能留下已经成功创建的部分测试记录，请使用同一批次重试。
