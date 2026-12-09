# Plan refactor giao diện Admin Pine Drink theo phong cách app 88

Tài liệu giao việc cho Codex / người refactor. Đọc hết mục 0–3 trước khi sửa bất kỳ file nào.

- Repo: `Pine-Drink-FE` (Angular 15, module kiểu NgModule, không standalone; `ng`, `tsc` theo `package.json`).
- Phạm vi: toàn bộ khu **admin** (`/admin/*`). Mục tiêu: giao diện gọn, đồng nhất, đúng chức năng, giống bố cục app 88 (EasyBooks `88ebweb`), bỏ hết phần trang trí kiểu "AI" gây rối mắt.
- Nguồn tham chiếu: `C:\Document\ProjectEb\88ebweb\src\main\webapp` (xem mục 2). Chỉ **đọc** để bám hình thức, **không copy code / thư viện** sang.

---

## 0. Quy tắc cứng (vi phạm là làm lại)

1. **Chỉ đổi giao diện.** Không đổi: logic TS, service, API, routing, guard, phân quyền (`accessControl.can(...)`, `roles`, `permission` ở menu), tên field form, thứ tự gọi API.
2. **Giữ nguyên mọi `id` và `aria-label`** có sẵn trên nút/input (vd `open-create-category-btn`, `refresh-categories-btn`, `toggle-...`): có thể test/e2e dựa vào.
3. **Không thêm dependency** (không Bootstrap, jQuery, FontAwesome, Tailwind mới...). Dựng bằng SCSS thuần + component dùng chung. Icon giữ **Material Symbols Outlined** (đang dùng).
4. **Không đụng** `features/client/*`, `features/auth/*`, `layout/client-layout`, `layout/auth-layout`. Biến toàn cục `--pine-*` / `--color-*` đang được client dùng: **không xóa/đổi giá trị**. Toàn bộ token & style admin mới đặt dưới scope `.admin-shell` (xem 3.1).
5. Mỗi trang chuyển xong phải **xóa phần SCSS riêng đã thừa** của trang đó. Không để hai kiểu cùng tồn tại trong một trang.
6. Không viết hex màu trực tiếp trong SCSS trang; chỉ dùng biến `--ui-*`.
7. Không dùng: header hero lớn (xem 4A), gradient, emoji làm icon/logo, `box-shadow` lớn/mờ, `border-radius` > 10px, chip bo tròn hoàn toàn (999px), animation trang trí, chữ in nghiêng làm điểm nhấn, câu slogan/mô tả quảng cáo.
8. Mỗi bước = 1 commit riêng, message có mã Jira của dự án (hỏi chủ dự án nếu chưa có). Không `git add -A`.
9. Sau mỗi bước chạy `npx tsc -p tsconfig.app.json --noEmit`; sau mỗi nhóm trang chạy `ng build` (development). Lỗi build/tsc phải sửa trước khi sang bước tiếp.
10. Không chắc → **dừng hỏi**, không đoán. Phát sinh ngoài phạm vi → ghi vào mục 10, không tự sửa.

---

## 1. Hiện trạng cần gỡ ("nhìn bẩn mắt")

Đã xác nhận trong code:

| # | Vấn đề | Vị trí |
|---|---|---|
| 1 | Hero slogan + mô tả quảng cáo đầu trang (`<h1>`, `<p>`, `.admin-head`, `.head-copy`) | mọi trang admin; chuẩn hóa trong `ADMIN_UI_GUIDE.md` |
| 2 | Logo emoji 🍍 | `layout/admin-layout/admin-layout.component.html` (`.brand-logo__mark`) |
| 3 | Gradient (vd avatar `linear-gradient(135deg,#facc15,#22c55e)`), bóng đổ mềm, `--radius-card: 20px`, chip bo tròn | `styles.scss`, nhiều SCSS trang |
| 4 | Thẻ thống kê `.stats-strip` / `.stat-card` chiếm chỗ ở đầu trang list | categories, toppings, products, branches... |
| 5 | Mỗi trang tự viết SCSS dài (branches ~22KB, orders ~37KB, dashboard ~30KB), mỗi nơi một kiểu nút / chip / màu pastel | `features/*/pages/*/*.scss` |
| 6 | Hai bộ biến màu song song: `--pine-*` (`src/styles/theme-variables.scss`) và `--color-*` (`src/styles.scss`) | — |
| 7 | Khối "Auth form premium tropical skin" và nhiều hardcode trong `styles.scss` (~1200 dòng) | `src/styles.scss` |
| 8 | Nút kiểu `.btn.primary`, `.btn.ghost`, `.mini-btn`, `.icon-btn` mỗi trang một định nghĩa | các SCSS trang |

---

## 2. Chuẩn giao diện 88 cần bám (đọc từ mã nguồn 88)

Giá trị lấy từ `88ebweb/src/main/webapp/content/assets/**` (SCSS template Bootstrap 4 "Bamburgh"). `rem` quy đổi theo 16px.

### 2.1 Số đo & màu của 88

| Hạng mục | Giá trị 88 | Nguồn |
|---|---|---|
| Font | Heebo, sans-serif | `core/_variables.scss` `$font-family-sans-serif` |
| Cỡ chữ nền | 0.85rem ≈ **13.6px** | `$font-size-base` |
| Màu chữ nền | `#3b3e66` | `$body-color = $gray-900` |
| Màu chính (primary) | `#3c44b1` | `$first` |
| Thành công | `#1bc943` · Cảnh báo `#f4772e` · Nguy hiểm `#f83245` | `$green/$orange/$red` |
| Nền trang | `#ffffff` | `$body-bg` |
| Nền xám nhạt | `#f8f9ff` (gray-100), `#eeeff8` (gray-300) | `$gray-100/300` |
| Bo góc chung | 0.65rem ≈ **10.4px** (input/ô nhỏ dùng `$border-radius-sm`) | `$border-radius` |
| Header | cao **45px**, nền trắng | `layout-components/header/_variables.scss` |
| Sidebar | rộng **240px**, thu gọn **65px**, nền tối `#3b3e66` (hoặc trắng ở bản light) | `layout-components/sidebar/_variables.scss` |
| Mục menu hover/active | nền `rgba(#000, .15)`, chữ trắng | `sidebar-menu/themes/_dark.scss` |
| Tiêu đề card | `card-header--title`: **đậm, IN HOA, 18px**; bên phải `card-header--actions` | `entities/*` template |
| Nút công cụ `btn-tool-bar-*` | nền đặc theo màu vai trò, chữ trắng, không viền; **hover**: nền = màu vai trò 15% opacity, chữ = màu vai trò | `components/Buttons/_base.scss` |
| Padding nút | 0.1rem × 0.5rem (rất gọn) | `$input-btn-padding-*` |
| Bảng | `table table-hover table-striped`, ô padding 0.25rem (dày đặc), viền `darken($border-color,5%)` | `$table-*` |
| Header bảng | nền `rgba(#eeeff8,.7)` hơi bão hòa thấp, chữ `#3b3e66`, tiêu đề cột căn giữa | `$table-head-bg/color` |
| Hàng so le (striped) | `desaturate(#f8f9ff,30%)` | `$table-accent-bg` |
| Hàng hover | `#fbeed1` (vàng nhạt) | `$table-hover-bg` |
| Tooltip nút | có kèm phím tắt, vd "Thêm (Ctrl + I)" | `entities/*` template |

### 2.2 Cấu trúc trang danh sách của 88 (rút gọn từ `danh-muc/accounting-object/list/*.html`)

```
<div>
  <div class="card card-box mb-5">
    <div class="card-header">                      ← hàng 1: tiêu đề
      <div class="card-header--title"><b>TÊN CHỨC NĂNG</b></div>
      <div class="card-header--actions">Trợ giúp</div>
    </div>
    <div class="card-header">                      ← hàng 2: thanh công cụ
      [Thêm][Kết xuất][Nhập từ excel][Hàng loạt ▾]    (nút đặc theo vai trò, ẩn/hiện theo quyền)
    </div>
    <div class="card-body p-0">                     ← bảng
      <div class="table-responsive"><table class="table table-hover table-striped">…</table></div>
    </div>
    phân trang ở cuối
  </div>
</div>
```

**Lưu ý:** 88 không có thẻ thống kê, không có hero. Đây là điểm khác biệt chính so với Pine hiện tại.

### 2.3 Màu mặc định cho Pine (đã chốt trong plan này, đổi được ở mục 9)

Giữ **xanh Pine làm màu chính**, lấy **bố cục, kích thước, quy tắc nút của 88**. Bảng token ở 3.1 là bản mặc định; cột "88 gốc" dùng nếu chủ dự án muốn đổi hẳn sang màu 88.

---

## 3. Thiết kế hệ thống

### 3.1 Design tokens (tạo `src/styles/_admin-tokens.scss`)

Khai báo trong selector `.admin-shell` (để không ảnh hưởng client). Import vào `src/styles.scss` ở dòng đầu (sau reset), **không** xóa `theme-variables.scss`.

```scss
.admin-shell {
  /* Font & chữ */
  --ui-font: 'Heebo', system-ui, sans-serif;
  --ui-fs-base: 13.6px;
  --ui-fs-sm: 12px;
  --ui-fs-title: 18px;          /* tiêu đề card */
  --ui-text: #1f2937;           /* 88 gốc: #3b3e66 */
  --ui-text-muted: #6b7280;

  /* Màu vai trò */
  --ui-primary: #166534;        /* 88 gốc: #3c44b1 */
  --ui-primary-hover-bg: rgba(22, 101, 52, .15);
  --ui-success: #1bc943;
  --ui-warning: #f4772e;
  --ui-danger:  #f83245;
  --ui-info:    #0ea5e9;

  /* Bề mặt */
  --ui-bg: #f4f6f8;             /* nền vùng nội dung */
  --ui-surface: #ffffff;        /* card */
  --ui-border: #dde1e7;
  --ui-th-bg: #eceff4;          /* header bảng */
  --ui-row-stripe: #f8f9ff;
  --ui-row-hover: #fbeed1;

  /* Khung layout */
  --ui-header-h: 45px;
  --ui-sidebar-w: 240px;
  --ui-sidebar-w-collapsed: 65px;
  --ui-sidebar-bg: #14341f;     /* 88 gốc: #3b3e66 */
  --ui-sidebar-item-hover: rgba(0, 0, 0, .15);

  /* Hình khối */
  --ui-radius: 8px;             /* nút, input, card */
  --ui-radius-sm: 4px;
  --ui-shadow: 0 1px 2px rgba(15, 23, 42, .06);  /* duy nhất 1 mức bóng */
  --ui-gap: 8px;                /* thang khoảng cách: 4 / 8 / 12 / 16 / 24 */
  --ui-focus: 0 0 0 2px rgba(22, 101, 52, .35);
}
```

Quy tắc: khoảng cách chỉ dùng bội của 4px (4/8/12/16/24). Chỉ 1 mức `box-shadow`. Chỉ 3 cỡ chữ (12 / 13.6 / 18) + `h` nội dung tối đa 18px.

### 3.2 Font

`src/index.html`: thêm Heebo (400/500/700) từ Google Fonts, **giữ** Material Symbols, **giữ** Plus Jakarta Sans nếu client còn dùng. Áp `font-family: var(--ui-font)` chỉ trong `.admin-shell`.

### 3.3 Primitives toàn cục (tạo `src/styles/_admin-ui.scss`)

Toàn bộ nằm trong `.admin-shell { … }`. Tên class (đặt đúng như dưới để các trang dùng chung):

| Class | Quy cách |
|---|---|
| `.ui-card` | nền `--ui-surface`, viền 1px `--ui-border`, radius `--ui-radius`, shadow `--ui-shadow`, `margin-bottom:16px` |
| `.ui-card__head` | flex, `justify-content:space-between`, `padding:10px 12px`, viền dưới `--ui-border` |
| `.ui-card__title` | `font-size:var(--ui-fs-title)`, `font-weight:700`, `text-transform:uppercase`, `margin:0` |
| `.ui-card__actions` | flex, `gap:8px` |
| `.ui-card__body` | `padding:12px` (biến thể `.ui-card__body--flush` padding 0 cho bảng) |
| `.ui-toolbar` | flex wrap, `gap:8px`, `padding:8px 12px`, viền dưới |
| `.ui-btn` | `height:30px; padding:0 12px; border:1px solid transparent; border-radius:var(--ui-radius); font-size:var(--ui-fs-base); display:inline-flex; align-items:center; gap:6px; cursor:pointer`; icon `font-size:18px` |
| `.ui-btn--add` | nền `--ui-success`, chữ trắng |
| `.ui-btn--primary` | nền `--ui-primary`, chữ trắng (Kết xuất, Lưu) |
| `.ui-btn--warning` | nền `--ui-warning`, chữ trắng (Nhập Excel) |
| `.ui-btn--danger` | nền `--ui-danger`, chữ trắng (Xóa) |
| `.ui-btn--default` | nền trắng, viền `--ui-border`, chữ `--ui-text` (Làm mới, Hủy) |
| hover `.ui-btn--*` (trừ default) | nền = màu vai trò 15% opacity, chữ = màu vai trò (đúng hành vi `btn-tool-bar-*` của 88); viết bằng `color-mix(in srgb, var(--x) 15%, white)` hoặc biến `--*-soft` |
| `:disabled` | `opacity:.5; cursor:not-allowed` |
| `:focus-visible` | `box-shadow:var(--ui-focus)` (bắt buộc, không bỏ outline mà không thay thế) |
| `.ui-btn--icon` | `width:28px; padding:0` (nút icon trong bảng); luôn có `aria-label` và `title` |
| `.ui-table` | `width:100%; border-collapse:collapse; font-size:var(--ui-fs-base)`; `th,td{padding:4px 8px; border:1px solid var(--ui-border)}` |
| `.ui-table thead th` | nền `--ui-th-bg`, chữ `--ui-text`, `font-weight:600`, căn giữa, sticky top |
| `.ui-table tbody tr:nth-child(even)` | nền `--ui-row-stripe` |
| `.ui-table tbody tr:hover` | nền `--ui-row-hover` |
| `.ui-table-wrap` | `overflow:auto; max-height:` tùy trang; bảng cuộn ngang ở mobile |
| `.ui-input`, `.ui-select` | `height:30px; padding:0 8px; border:1px solid var(--ui-border); border-radius:var(--ui-radius-sm)`; focus có `--ui-focus` |
| `.ui-field` | cặp label (12px, `--ui-text-muted`) + control, xếp dọc, gap 4px |
| `.ui-badge` | `display:inline-block; padding:1px 8px; border-radius:var(--ui-radius-sm); font-size:12px; font-weight:600` |
| `.ui-badge--success/--muted/--warning/--danger/--info` | nền nhạt (màu vai trò 15%) + chữ màu vai trò đậm; **không** viền tròn, **không** chấm màu trang trí |
| `.ui-summary` | 1 dòng chữ nhỏ thay thẻ thống kê, vd "Tổng: 12 · Đang bật: 8 · Tạm ẩn: 4" |
| `.ui-alert--error` | nền `--ui-danger` 10%, viền trái 3px `--ui-danger`, chữ đậm |

### 3.4 Layout (`layout/admin-layout`)

Giữ nguyên mọi biến/hàm TS (`sidebarOpen`, `sidebarCollapsed`, `toggleSidebarCollapse`, `toggleSection`, `expandedSectionId`, `activeSectionId`, `visibleNavSections`, `isActive`, `hrContextParams`, `isDeliveryOnly`, `logout`, `onSidebarScroll`). Chỉ đổi HTML/SCSS:

- **Sidebar** (`.admin-sidebar`): rộng `--ui-sidebar-w`, thu gọn `--ui-sidebar-w-collapsed` (đã có logic collapse), nền `--ui-sidebar-bg`, chữ trắng 13.6px. Mục menu cao 36px, icon 20px; hover/active nền `--ui-sidebar-item-hover` + viền trái 3px màu `--ui-success` cho mục đang chọn. Tiêu đề nhóm (`.module-group__title`): 11px, in hoa, trắng 40% opacity. Nút đăng xuất ở cuối, kiểu mục menu thường.
- **Logo** (`.brand-card`): bỏ emoji 🍍. Dùng chữ "Pine Drink" đậm 16px + dòng nhỏ "Quản trị"; nếu có file logo thì dùng `<img>` cao 28px (hỏi chủ dự án file logo; chưa có thì chỉ chữ).
- **Header trên** (mới): cao `--ui-header-h`, nền trắng, viền dưới `--ui-border`; trái: nút hamburger (tận dụng nút toggle sidebar) + breadcrumb/tên trang; phải: tên người dùng + vai trò. Nếu header hiện không có phần tử nào cho user thì chỉ thêm khung, không thêm dữ liệu mới ngoài những gì `AuthService` đã cung cấp.
- **Vùng nội dung**: nền `--ui-bg`, padding 16px (12px < 768px), nội dung full chiều rộng (không `max-width` hẹp ở giữa).
- **Delivery mode** (`isDeliveryOnly`): giữ khối `.delivery-status-card`, chỉ đổi style cho khớp token.
- **Mobile** (< 992px): sidebar thành off-canvas (đã có `sidebarOpen`), thêm overlay `rgba(0,0,0,.4)` bấm để đóng.

### 3.5 Component dùng chung (`src/app/shared/components`, khai báo trong `shared.module.ts` + export)

Mở rộng cái có sẵn, không viết lại. API cố định để trang nào cũng gọi giống nhau.

1. **`app-page-header`** (có sẵn `title`, `description`): đổi thành **thanh tiêu đề card** = `ui-card__head`. Input: `title` (bắt buộc, hiển thị IN HOA bằng CSS). **Bỏ input `description` khỏi UI** (giữ `@Input` để không vỡ chỗ gọi, nhưng không render); slot `<ng-content select="[actions]">` cho nút phải.
2. **`app-card`** (mới): wrapper `ui-card`; input `title?`, `flush = false`; slot `[actions]`, `[toolbar]`, nội dung mặc định.
3. **`app-status-badge`** (mới): input `status: string`, `labels?: Record<string,string>`; map `ACTIVE→success`, `INACTIVE→muted`, `OUT_OF_STOCK→warning`, `PENDING/CONFIRMED/PREPARING/READY/DELIVERING/COMPLETED/CANCELLED/REJECTED` theo `src/styles/_status-variables.scss`; nhãn tiếng Việt lấy từ `BusinessLabelPipe` (`shared/pipes/business-label.pipe.ts`).
4. **`app-admin-pagination`** (có sẵn): giữ nguyên input/output (`page`, `totalPages`, `totalItems`, `pageSize`, `pageSizeOptions`, `itemLabel`, `showPageSize`, `disabled`, `pageChange`, `pageSizeChange`); chỉ restyle: một hàng gọn, nút 28px, chữ 12–13.6px, đặt trong `ui-card__body` cuối bảng.
5. **`app-empty-state`** (có sẵn): restyle gọn (icon 32px xám, tiêu đề 13.6px đậm, mô tả 12px muted), nằm trong ô bảng hoặc giữa card, không khung màu.
6. **`app-confirm-dialog`** (có sẵn) + **drawer/modal tạo-sửa**: dùng chung khung `ui-modal` (header: tiêu đề in hoa 14–16px + nút đóng; body; footer: [Hủy `ui-btn--default`][Lưu `ui-btn--primary`] căn phải). Xác nhận xóa dùng nút `ui-btn--danger` với nhãn "Xóa vĩnh viễn" (đã có từ đợt chuyển xóa cứng).
7. **`app-combobox`** (có sẵn): restyle theo `.ui-input` (cao 30px, radius `--ui-radius-sm`).

Mẫu HTML chuẩn của trang danh sách (copy cho mọi trang list):

```html
<section class="ui-page" aria-label="Quản lý danh mục">
  <app-card>
    <app-page-header title="Danh mục sản phẩm">
      <span actions>…link/nút phụ nếu có…</span>
    </app-page-header>

    <div class="ui-toolbar">
      <button id="open-create-category-btn" type="button" class="ui-btn ui-btn--add"
              title="Thêm danh mục" (click)="openCreateDrawer()">
        <span class="material-symbols-outlined">add</span>Thêm
      </button>
      <button id="refresh-categories-btn" type="button" class="ui-btn ui-btn--default"
              (click)="refresh()" [disabled]="loading">
        <span class="material-symbols-outlined">refresh</span>Làm mới
      </button>
      <!-- bộ lọc: ui-input tìm kiếm + app-combobox trạng thái, nằm cùng hàng, đẩy sang phải -->
    </div>

    <p class="ui-summary">Tổng: {{ pageData.totalElements }} · Đang bật: {{ activeCount }} · Tạm ẩn: {{ inactiveCount }}</p>
    <div class="ui-alert--error" *ngIf="errorMessage">{{ errorMessage }}</div>

    <div class="ui-table-wrap">
      <table class="ui-table">
        <thead><tr><th>Mã</th><th>Tên</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
        <tbody>
          <tr *ngFor="let c of filteredCategories; trackBy: trackById">
            …
            <td><app-status-badge [status]="c.status"></app-status-badge></td>
            <td class="ui-actions"><!-- ui-btn--icon: sửa, xóa; giữ *ngIf theo quyền --></td>
          </tr>
        </tbody>
      </table>
      <app-empty-state *ngIf="!loading && !filteredCategories.length" title="Không có danh mục" icon="inventory_2"></app-empty-state>
    </div>

    <app-admin-pagination …giữ nguyên binding hiện có…></app-admin-pagination>
  </app-card>
</section>
```

Ghi chú cho mẫu: tên biến (`pageData`, `activeCount`, `filteredCategories`, `loading`, `errorMessage`...) là của trang Category; trang khác giữ **đúng tên biến hiện có** của chính nó.

---

## 4. Quy tắc chuyển đổi từng loại phần tử

| Hiện tại | Chuyển thành |
|---|---|
| `<header class="admin-head">` + `h1` + `p` | `<app-page-header title="…">`, bỏ `p` |
| Hai nút đầu trang (`Làm mới`, `Thêm …`) | `ui-toolbar`: `Thêm` = `ui-btn--add`, `Làm mới` = `ui-btn--default` |
| `.stats-strip` / `.stat-card` | 1 dòng `.ui-summary` (số liệu lấy từ biến sẵn có, không thêm API) |
| `.filter-bar`, `.search-box`, `.status-filter` | cùng hàng trong `ui-toolbar`: `input.ui-input` + `app-combobox` |
| Card/lưới dạng thẻ cho dữ liệu dạng bảng (nếu có) | `ui-table` (bảng) — trừ trang đặc thù (mục 5) |
| `.btn.primary/.ghost/.compact`, `.mini-btn`, `.icon-btn` | `ui-btn` + biến thể vai trò (`--add/--primary/--warning/--danger/--default/--icon`) |
| Chip trạng thái tự viết | `app-status-badge` |
| Màu hex / pastel trong SCSS trang | biến `--ui-*` |
| Drawer tạo/sửa | giữ hành vi, đổi cấu trúc về `ui-modal` (header/body/footer chuẩn) |

Nhãn nút: động từ ngắn ("Thêm", "Sửa", "Xóa", "Lưu", "Hủy", "Làm mới", "Kết xuất"). Tiêu đề trang = tên chức năng trong menu. Không dấu chấm than, không câu quảng cáo, không emoji.

---

## 4A. Header đầu trang kiểu "hero to" — bỏ hoàn toàn (bổ sung)

Nhiều trang admin đang mở đầu bằng một khối lớn như trang `reports/pages/report-processes-page` ("Tiến trình xuất báo cáo"): thanh pill nhỏ in hoa trên cùng (eyebrow, vd "BÁO CÁO BẤT ĐỒNG BỘ"), tiêu đề `h1` rất lớn, dòng mô tả, nền gradient/kem-xanh, bo góc lớn, nút "Quay lại"/"Làm mới" nằm góc phải; bên dưới là hàng thẻ thống kê (Tổng / Đang xử lý / Hoàn tất / Lỗi) rồi một khung bộ lọc bo tròn riêng. Toàn bộ khối này chiếm khoảng 1/3 màn hình trước khi thấy dữ liệu. Kiểu 88 **không có** khối này: tiêu đề chỉ là một thanh mỏng trong card, công cụ và bộ lọc nằm ngay dưới, dữ liệu lên ngay.

### Quy tắc

| Phần tử hero hiện tại | Xử lý theo kiểu 88 |
|---|---|
| Pill eyebrow (`BÁO CÁO BẤT ĐỒNG BỘ`, nhãn nhóm nhỏ trên tiêu đề) | **Xóa.** Không thay bằng gì (ngữ cảnh đã có ở menu trái / breadcrumb) |
| `h1` lớn (28–40px) | Thành `.ui-card__title`: **IN HOA, đậm, 18px**, nằm trong thanh đầu card cao ~44px, `margin:0` |
| Dòng mô tả dưới tiêu đề | **Xóa.** Nếu mô tả chứa thông tin cần thiết cho người dùng, chuyển thành `title` (tooltip) của tiêu đề hoặc placeholder, không để thành đoạn văn |
| Nền gradient / kem-xanh / viền bo 20px | Nền trắng `--ui-surface`, viền 1px `--ui-border`, radius `--ui-radius`, không gradient |
| Nút "Quay lại …" (vd "Bảng kê bán hàng") | Link/nút `ui-btn--default` nằm ở `.ui-card__actions` bên phải thanh tiêu đề, icon mũi tên 18px; nhãn ngắn ("Quay lại") hoặc giữ tên trang đích nếu cần |
| Nút "Làm mới" | `ui-btn--default` trong **thanh công cụ** (hàng dưới thanh tiêu đề), cạnh các nút tạo/xuất |
| Hàng thẻ thống kê (Tổng / Đang xử lý / Hoàn tất / Lỗi) | **Xóa thẻ.** Thành 1 dòng `.ui-summary` dưới thanh công cụ: `Tổng: 0 · Đang xử lý: 0 · Hoàn tất: 0 · Lỗi: 0`; số 0 hiển thị `0`, không để trống |
| Khung bộ lọc bo tròn riêng | **Gộp vào thanh công cụ** của cùng card (không còn card riêng): một hàng `ui-toolbar` gồm các `.ui-field` cỡ nhỏ (label 12px trên control 30px) + `[Đặt lại]` `ui-btn--default` + `[Lọc]` `ui-btn--primary`, xuống dòng gọn khi hẹp |
| Ô ngày native `mm/dd/yyyy` | Giữ `input type="date"` nhưng dùng `.ui-input` (cao 30px, bo `--ui-radius-sm`); **kiểm placeholder/định dạng hiển thị** theo locale `vi` nếu app đang cấu hình, không tự ý đổi cách parse giá trị |
| `select` loại/định dạng/trạng thái | `app-combobox` hoặc `select.ui-select` cao 30px, cùng hàng |

### Khuôn thay thế (áp cho MỌI trang đang có hero)

```html
<section class="ui-page">
  <app-card>
    <app-page-header title="Tiến trình xuất báo cáo">
      <a actions class="ui-btn ui-btn--default" routerLink="/admin/reports">
        <span class="material-symbols-outlined">arrow_back</span>Quay lại
      </a>
    </app-page-header>

    <div class="ui-toolbar">
      <button type="button" class="ui-btn ui-btn--default" (click)="refresh()" [disabled]="loading">
        <span class="material-symbols-outlined">refresh</span>Làm mới
      </button>
      <!-- bộ lọc cùng hàng -->
      <div class="ui-field"><label>Từ ngày tạo</label><input type="date" class="ui-input" …></div>
      <div class="ui-field"><label>Đến ngày tạo</label><input type="date" class="ui-input" …></div>
      <!-- loại báo cáo / định dạng / trạng thái: app-combobox -->
      <button type="button" class="ui-btn ui-btn--default">Đặt lại</button>
      <button type="button" class="ui-btn ui-btn--primary">Lọc</button>
    </div>

    <p class="ui-summary">Tổng: {{ total }} · Đang xử lý: {{ running }} · Hoàn tất: {{ done }} · Lỗi: {{ failed }}</p>
    <!-- bảng ui-table + app-admin-pagination -->
  </app-card>
</section>
```

(Tên biến `total/running/done/failed`, hàm `refresh()`, binding bộ lọc: **giữ đúng tên có sẵn** trong trang, đoạn trên chỉ là minh họa.)

### Việc phải làm khi áp dụng

1. Tìm mọi trang còn hero: `grep -rniE "eyebrow|hero|admin-head|page-hero|head-copy|master-hero|studio-hero" src/app/features --include=*.html --include=*.scss` (bỏ `features/client`, `features/auth`); lập danh sách rồi xử lý từng trang theo bảng trên.
2. Xóa luôn SCSS của hero (`.hero*`, `.eyebrow`, `.admin-head`, `.head-copy`, gradient nền, `.stats-strip`, `.stat-card`, khung `.filter-card` bo lớn) sau khi trang đã chuyển.
3. `app-page-header` mới **không còn render mô tả**; các chỗ truyền `description` không cần sửa (input giữ để tương thích) nhưng nên bỏ dần khi chuyển trang.
4. Với trang có dữ liệu thống kê quan trọng đối với nghiệp vụ (vd Dashboard) thì **không** thuộc quy tắc này: thẻ số liệu là nội dung chính, giữ ở mục 5.2.

### Ảnh tham chiếu

Ảnh chụp trang "Tiến trình xuất báo cáo" (hero + 4 thẻ thống kê + khung lọc) là ví dụ **trước** cho quy tắc 4A. Ảnh kiểm tra trước/sau chỉ lưu cục bộ, không commit vào repository. Đối chiếu cùng màn: dữ liệu bảng phải xuất hiện trong màn hình đầu tiên (1366×768) mà không cần cuộn.

---

## 5. Phạm vi trang & thứ tự

### 5.1 Chuyển hẳn sang chuẩn mới (theo thứ tự)

| # | Trang | File | Ghi chú riêng |
|---|---|---|---|
| 1 | Danh mục | `features/categories/pages/categories-page` | **Trang mẫu**, làm trước, chờ duyệt (bước 5) |
| 2 | Phần thêm (master) | `features/toppings/pages/toppings-page` | có bảng + card mobile; giữ cả hai nhưng restyle |
| 3 | Chi nhánh | `features/branches/pages/branches-page` | **giữ nguyên khối bản đồ leaflet** (chỉ đổi khung ngoài) |
| 4 | Mã giảm giá | `features/vouchers/pages/vouchers-page` | trang dạng "vé" (`.ticket-btn`): đổi sang bảng chuẩn; giữ nghiệp vụ lọc theo trạng thái/thời hạn |
| 5 | Sản phẩm | `features/products/pages/product-list`, `product-detail` | `product-detail` là form dài: dùng `ui-card` + lưới 2 cột `ui-field`, footer [Hủy][Lưu] |
| 6 | Biến thể | `features/products/pages/product-variants-page` | |
| 7 | Phần thêm theo sản phẩm | `features/products/pages/product-toppings-page` | |
| 8 | Tồn kho theo ngày | `features/products/pages/daily-stocks-page` | bảng nhập số: input `ui-input` căn phải |
| 9 | Tài khoản | `features/accounts/pages/accounts-page` | |
| 10 | Phân quyền | `features/permissions/pages/permissions-page` | ma trận quyền: giữ cấu trúc, restyle checkbox/ô |
| 11 | Khách hàng | `features/customers/pages/customers-page` | |
| 12 | Đơn hàng | `features/orders/pages/order-list` | bảng dày; badge trạng thái dùng `app-status-badge` (màu từ `_status-variables.scss`) |
| 13 | Báo cáo | `features/reports/pages/reports-page`, `report-processes-page` | |

### 5.2 Chỉ áp token + khung ngoài (không dựng lại bố cục bên trong)

`dashboard-page`, `chat-realtime-page`, `attendance-payroll` (`attendance-payroll.component.*`), khu vực giao hàng (`delivery-mode`). Việc làm: font/màu/bo góc theo token, bọc `app-card` nếu hợp lý, bỏ gradient/emoji/bóng nặng. Biểu đồ, khung chat, lưới chấm công giữ nguyên bố cục.

### 5.3 Ngoài phạm vi

`features/client/*`, `features/auth/*`, `layout/client-layout`, `layout/auth-layout`.

---

## 6. Các bước thực hiện

### Bước 0 — Chuẩn bị
- `git status` sạch, tạo nhánh làm việc theo quy tắc nhóm.
- `ng serve`, chụp ảnh **trước** của mọi trang mục 5.1/5.2 (desktop 1366×768 và mobile 375×812) vào `docs/ui-before/` để kiểm tra cục bộ; các thư mục ảnh trước/sau được bỏ qua trong Git.
- Chạy `npx tsc -p tsconfig.app.json --noEmit` ghi lại baseline.

### Bước 1 — Tokens + font + primitives
Tạo `_admin-tokens.scss`, `_admin-ui.scss` (mục 3.1, 3.3), import vào `styles.scss`; thêm Heebo vào `index.html`. **Chưa đổi trang nào.**
Kiểm: `ng build`; mở vài trang bất kỳ, giao diện không đổi (vì chưa trang nào dùng class mới); client không ảnh hưởng.

### Bước 2 — Layout admin
Làm theo 3.4. Kiểm: đăng nhập admin, thu gọn/mở sidebar, mở mục con, đăng xuất, tài khoản `DELIVERY` (isDeliveryOnly) thấy đúng khu giao hàng, mobile off-canvas hoạt động.

### Bước 3 — Component dùng chung
Làm theo 3.5 (page-header, app-card, app-status-badge, pagination, empty-state, ui-modal/confirm-dialog, combobox restyle). Đăng ký vào `shared.module.ts`. Kiểm: `ng build`; các trang chưa chuyển vẫn render (page-header/pagination/empty-state đổi style nhưng API không đổi).

### Bước 4 — Trang mẫu: Danh mục
Chuyển `categories-page` hoàn chỉnh theo mục 3.5 mẫu + mục 4: toolbar, tóm tắt 1 dòng, bảng, badge, phân trang, modal tạo/sửa (có control `status` ở chế độ sửa), xác nhận "Xóa vĩnh viễn", toast lỗi 409. Xóa SCSS thừa (mục tiêu < ~120 dòng).
**DỪNG tại đây**: chụp ảnh sau, gửi chủ dự án duyệt. Chỉ làm bước 5 khi được chấp thuận; chỉnh component theo góp ý trước.

### Bước 5 — Chuyển hàng loạt
Theo thứ tự bảng 5.1. Mỗi trang 1 commit. Mỗi trang xong kiểm checklist mục 7.

### Bước 6 — Trang đặc thù
Áp 5.2. 1 commit cho toàn bộ nhóm này.

### Bước 7 — Dọn dẹp + tài liệu
- Rà `styles.scss`: xóa phần chỉ phục vụ giao diện admin cũ (hero, `premium tropical` **chỉ** nếu không dùng ở auth/client; kiểm bằng grep trước khi xóa). Gộp biến trùng trong phạm vi `.admin-shell`.
- Xóa class CSS mồ côi: tìm bằng grep tên class còn trong `.scss` mà không còn trong `.html/.ts`.
- Viết lại `ADMIN_UI_GUIDE.md`: bỏ mục "Hero typography" và "Copywriting rule" kiểu quảng cáo, thay bằng: tokens, card, toolbar, bảng, badge, modal, quy tắc nhãn nút.

---

## 7. Checklist mỗi trang (phải đạt hết)

- [ ] **Không còn header hero** (eyebrow pill, h1 lớn, mô tả, nền gradient, thẻ thống kê, khung lọc riêng); tiêu đề là thanh mỏng trong card, bộ lọc nằm trong thanh công cụ, dữ liệu hiện ngay trong màn hình đầu tiên (1366×768).
- [ ] Dùng `app-card`/`app-page-header`/`ui-toolbar`/`ui-table`/`app-status-badge`/`app-admin-pagination` chung; không còn hero, thẻ thống kê, gradient, emoji, bóng lớn, radius > 10px, chip tròn.
- [ ] Không còn hex màu hardcode trong SCSS trang; chỉ `var(--ui-*)`.
- [ ] Tiêu đề = tên chức năng, in hoa 18px; nhãn nút là động từ ngắn.
- [ ] Mọi `id`, `aria-label`, `*ngIf` quyền, `[disabled]`, `trackBy` cũ giữ nguyên.
- [ ] Tạo / sửa (kể cả `status` ở chế độ sửa) / xóa vĩnh viễn / lọc / phân trang / làm mới chạy như cũ; lỗi 409 hiện toast.
- [ ] Trạng thái rỗng, đang tải, lỗi đều có hiển thị (dùng `empty-state`, chữ "Đang tải...", `.ui-alert--error`).
- [ ] Bàn phím: Tab đi qua mọi nút, `:focus-visible` thấy rõ; nút icon có `aria-label`.
- [ ] Độ tương phản chữ ≥ 4.5:1 (kiểm màu chữ trên nền hàng hover/striped).
- [ ] Desktop 1366 và 1920: không tràn ngang; mobile 375: bảng cuộn ngang trong `.ui-table-wrap`, thanh công cụ xuống dòng gọn, không che nội dung.
- [ ] SCSS riêng của trang đã xóa phần thừa; không còn class mồ côi.
- [ ] `npx tsc -p tsconfig.app.json --noEmit` và `ng build` sạch.

---

## 8. Cách làm cho "đẹp và chuẩn" (hướng dẫn thẩm mỹ)

- **Mật độ**: 88 dày và gọn. Hàng bảng cao ~28–32px, nút cao 30px, khoảng cách bội của 4px. Đừng "thoáng" kiểu landing page.
- **Phân cấp bằng chữ, không bằng màu mè**: tiêu đề card in hoa đậm; nhãn cột đậm 600; dữ liệu thường 400; chú thích 12px muted.
- **Màu chỉ để báo hiệu**: xanh lá = thêm/thành công, primary = hành động chính, cam = cảnh báo/nhập, đỏ = xóa/lỗi. Phần còn lại trung tính (trắng/xám).
- **Căn lề**: chữ căn trái, số căn phải, tiêu đề cột và cột trạng thái/thao tác căn giữa. Cột thao tác cố định rộng, luôn ở ngoài cùng bên phải.
- **Thống nhất vị trí nút**: hành động tạo/xuất ở thanh công cụ góc trái; bộ lọc/tìm kiếm cùng hàng, đẩy sang phải; hành động từng dòng ở cột cuối.
- **Một kiểu cho một thứ**: mọi nút xóa trông giống nhau, mọi badge trạng thái dùng chung một component.
- **Đối chiếu ảnh 88**: nếu chủ dự án cung cấp ảnh màn thật của 88, ưu tiên ảnh hơn bảng số ở mục 2 khi hai bên lệch nhau.

---

## 9. Quyết định đã chốt / cần chốt

| Hạng mục | Lựa chọn | Ai chốt / ngày |
|---|---|---|
| Màu chính | Mặc định: xanh Pine `#166534` (cột "88 gốc" ở 3.1 nếu đổi) | cần chủ dự án xác nhận |
| Font | Heebo | |
| Icon | Giữ Material Symbols Outlined | |
| Thẻ thống kê đầu trang | Bỏ, thay bằng 1 dòng `.ui-summary` | cần xác nhận |
| Logo | Chữ "Pine Drink" (chưa có file logo) | cần file logo nếu muốn ảnh |
| Ảnh màn thật của 88 | (chưa có) | chủ dự án cung cấp |
| Mã Jira cho commit | (chưa có) | chủ dự án cung cấp |

---

## 10. Rủi ro & việc phát sinh

- 88 chạy Angular 21 + Bootstrap 4 + jQuery; dự án này Angular 15. Không copy code, chỉ bám hình thức.
- Màu/bo góc dùng bản Pine thay vì màu 88 gốc: nếu chủ dự án muốn giống hẳn thì đổi giá trị ở `_admin-tokens.scss` (một chỗ).
- 88 thiên về desktop; mobile là bản thu gọn tự thiết kế (bảng cuộn ngang).
- Trong lúc chuyển sẽ có trang mới lẫn trang cũ: bắt buộc dừng duyệt sau bước 4.
- Sửa SCSS hàng loạt dễ vỡ chỗ khác: dùng scope `.admin-shell`, xóa theo từng trang, so ảnh trước/sau.
- Chưa có test e2e/ảnh baseline trong repo: người làm phải tự chụp ảnh trước (bước 0).
- Việc ngoài phạm vi phát hiện khi làm (vd bug logic, nhãn quyền, API) → ghi tại đây, không tự sửa:

  _(chưa có)_

---

## 11. Ước tính

Bước 0–4: 5–7 ngày (có điểm dừng duyệt). Bước 5: ~0,5–1 ngày × 14 trang. Bước 6–7: 1–2 ngày. Tổng 2–3 tuần cho một người.
