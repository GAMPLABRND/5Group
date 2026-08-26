# SPEC_A: scope, roles, access, accounts, and master data

## 1. System overview

**System identity.** `TEAM_NO` is `5`. The `SYSTEM_NAME` candidate is `실험실 재고관리(시약, 표준품)`, so the fixed application title is `CSV실습과정 5조 실험실 재고관리(시약, 표준품)`. The candidate comes from the URS cover and introduction. [URS §1.1, §2.1]

This is a web-based training system for laboratory reagent and reference-standard inventory management, backed by Google Sheets. It manages item master data and lot-based receipt data, then moves a receipt through request, review, electronic signature, approval or rejection. Only approved lots may be opened and used; use changes inventory and the system manages manufacturer expiry and post-opening expiry. Role-based access control, electronic signatures, 감사추적, and data persistence support data integrity and CSV training. [URS §2.1, §2.2, §2.3]

The system must support master-data management, receipt and lot workflows, opening, use, adjustment, disposal, expiry monitoring, dashboards, ledgers, labels, exports, audit history, and account administration. It is not a full LIMS, an external-platform supplier-quality system, a cloud-infrastructure availability or disaster-recovery system, or an integration system for the classroom network. [URS §2.3, §2.4]

Implementation remains an educational mock system. It must not imply that it is an actual GMP production system. [URS-C-002]

## 2. Roles and seed accounts

### 2.1 URS roles

| Role code | Role name | Required responsibility and exclusion | Evidence |
|---|---|---|---|
| `ADMIN` | 관리자 | Register user accounts, set roles, activate or deactivate accounts, unlock accounts, reset passwords with a temporary password; register, edit, activate, and deactivate item, manufacturer, and storage-location master data; view and print dashboard, inventory, ledgers, and audit history. Must not create receipts, open lots, use stock, request adjustment or disposal, or approve or reject requests. | URS §6.1, URS-F-001, URS-F-010 to URS-F-012, URS-F-120 to URS-F-133 |
| `TESTER` | 사용자 | Create, draft, and request approval for new receipts; correct and re-request own rejected receipts; open approved lots; register use; invalidate own erroneous use records; request stock adjustment or disposal; view inventory and alarms; print ledgers and labels. | URS §6.1, URS-F-016 to URS-F-018, URS-F-051, URS §6.3 |
| `APPROVER` | 검토자 | Review receipt, stock-adjustment, and disposal requests; approve or reject through password re-entry electronic signature; view and print dashboard, inventory, ledgers, and audit history. Must not manage users or master data. | URS §6.1, URS §6.3 |

No `SUPERVISOR` role is defined in §6.1 or §6.3. The phrase `슈퍼바이저 이상` in URS-F-119 is therefore ambiguous. Apply the explicit §6.3 matrix as the RBAC source of truth until the orchestrator records the decision. [URS-F-119, URS §6.3]

### 2.2 Seed accounts

The URS supplies no account ID, person name, or role assignment. The following role fixtures are therefore required defaults. `1234` is the harness-mandated first-build temporary password, not a compliant normal password. Each row must have `must_change_password = true`; after the first successful login, only password change and logout are available until a compliant password is saved. [URS-E-001, URS-F-125 to URS-F-127, URS 근거 없음, 기본값]

| Seed lookup key | `user_id` | `name` | `role` | `status` | `password_state` | Initial password |
|---|---|---|---|---|---|---|
| `seed-admin` | `admin` | `관리자` | `ADMIN` | `ACTIVE` | `TEMPORARY` | `1234` |
| `seed-tester` | `tester` | `사용자` | `TESTER` | `ACTIVE` | `TEMPORARY` | `1234` |
| `seed-approver` | `approver` | `검토자` | `APPROVER` | `ACTIVE` | `TEMPORARY` | `1234` |

The seed route must look up rows by the unique `user_id`, append only missing rows, and never reset an existing password, role, account state, lock state, or training record. It must not create duplicate fixture accounts when rerun. The account selector displays `이름 (아이디, 역할)` and fills the selected ID and temporary password into masked inputs in the required order: account selection, ID, password. [URS-F-121, URS-F-140, design.md §8, URS 근거 없음, 기본값]

### 2.3 Account and session state model

Persist the three dimensions below independently so that inactive, locked, temporary-password, and expired-password conditions cannot overwrite one another.

| Dimension | Stored code | Korean display | Meaning and permitted transition | Evidence |
|---|---|---|---|---|
| Account status | `ACTIVE` | 활성 | Eligible to authenticate if not locked and password state permits. `ADMIN` may create active accounts and transition `INACTIVE` to `ACTIVE`. | URS-F-120, URS-F-123 |
| Account status | `INACTIVE` | 비활성 | Authentication is denied. Existing records, signatures, and audit history remain readable. Only `ADMIN` may restore `ACTIVE`. No physical delete. | URS-F-123, URS-F-124, URS-D-005 |
| Lock state | `UNLOCKED` | 잠금 해제 | Normal login failure counting applies. | URS-F-130 |
| Lock state | `LOCKED` | 잠금 | Set atomically on the fifth consecutive failed password attempt. Authentication is denied until `ADMIN` unlocks it. Unlock resets the failure counter to zero. | URS-F-130 |
| Password state | `TEMPORARY` | 임시 비밀번호 변경 필요 | Set on user creation and password reset. A successful temporary-password login creates a restricted session that can access only password change, logout, and session identity. | URS-F-125, URS-F-126 |
| Password state | `CURRENT` | 정상 | Normal role permissions apply until the password expires or the account is otherwise blocked. | URS-F-126, URS-F-129 |
| Password state | `EXPIRED` | 비밀번호 만료 | Set when server time is after `password_changed_at + 90 calendar days`. Only password change, logout, and session identity are allowed. | URS-F-129 |
| Session status | `ACTIVE` | 로그인됨 | Server-held session represented to the browser only by an httpOnly session cookie. Every authenticated request checks account and password state before authorization. | URS-F-122, URS-F-131, AGENTS.md §7 |
| Session status | `INVALIDATED` | 로그아웃됨 | Set immediately by direct logout, inactivity timeout, account-state rejection, or server validation. Cookie removal alone is not sufficient. | URS-F-131 to URS-F-133 |

Use a non-persistent browser session cookie so closing the browser does not retain a reusable browser credential. On every authenticated server request, reject and invalidate a session whose server-observed inactivity exceeds 15 minutes; otherwise update `last_activity_at`. This is required instead of client-side polling. [URS-F-131, URS-F-132, AGENTS.md §7]

### 2.4 Password, login, and account validations

| Operation | Server validation and outcome | Audit event | Evidence |
|---|---|---|---|
| Create account | `ADMIN` only. Require unique nonblank `user_id`, nonblank `name`, one of `ADMIN`, `TESTER`, `APPROVER`, and an active or inactive account state. Store the supplied temporary password and set `TEMPORARY`, `must_change_password = true`, zero failures, and unlocked state. | `USER_CREATE` with non-secret after value. | URS-F-120, URS-F-121, URS-F-125, URS-F-141 |
| Change role or account state | `ADMIN` only. Validate role enum. Recheck `status` on every login and active session request so an inactive account cannot continue using an old session. Do not delete the row. Record a reason for a state transition as a harness-required default. | `USER_ROLE_CHANGE`, `USER_ACTIVATE`, or `USER_DEACTIVATE`. | URS-F-120, URS-F-123, URS-F-124, URS-F-141, AGENTS.md §7 |
| Reset password | `ADMIN` only. Require a temporary password value, set `TEMPORARY`, `must_change_password = true`, update reset time, and invalidate all currently active sessions for the target user. The temporary value must never be returned by read APIs or written to audit values. | `PASSWORD_RESET`. | URS-F-125, URS-F-141 |
| First or reset login | Verify active and unlocked account and compare the temporary password. On success, create a restricted session and direct the user to `비밀번호 변경`. No menu, direct page, or mutable API may bypass the restriction. | `LOGIN_SUCCESS`; failed attempts use `LOGIN_FAILURE`. | URS-F-126, URS-F-122, URS-F-141 |
| Normal password change | Verify the current password for an existing normal user. New value must be at least 12 characters and include at least one uppercase English letter, lowercase English letter, number, and special character. Reject a match against any of the five most recent normal passwords. On success, retain the latest five history values, set `CURRENT`, update `password_changed_at`, clear `must_change_password`, and preserve the current session. | `PASSWORD_CHANGE`, without the password itself. | URS-F-127 to URS-F-129, URS-F-141 |
| Password expiry | At session creation and each server authorization check, compare server KST date/time with `password_changed_at + 90 days`. Change effective access to `EXPIRED` and restrict access until a compliant new password is stored. | `PASSWORD_EXPIRED` when the state first changes. | URS-F-129, AGENTS.md §7 |
| Failed login | Count only consecutive password failures for an existing active account. Reset the counter after a successful password verification. On failure five, atomically set `LOCKED`; locked accounts never authenticate. Only `ADMIN` can unlock. | `LOGIN_FAILURE`, then `ACCOUNT_LOCK`; `ACCOUNT_UNLOCK` when released. | URS-F-130, URS-F-141 |
| Logout | Authenticated user only. Invalidate the current server session and clear its cookie. A new access attempt must perform login, never reuse that session. | `LOGOUT` or `AUTO_LOGOUT`. | URS-F-131 to URS-F-133, AGENTS.md §7 |

The normal-password rule can be tested with `^(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9])(?=.*[^A-Za-z0-9]).{12,}$`. The temporary fixture password `1234` is exempt only until the forced first change, because the harness fixes that first-build value while URS-F-126 separately limits its access. [URS-F-126, URS-F-127, AGENTS.md §3]

The educational simplification permits plain-text password persistence only in the server-side educational data store. Password values, password history, and temporary passwords must not be returned by list, detail, session, or audit APIs, must remain masked in login and electronic-signature inputs, and must not be printed. [URS-F-134, AGENTS.md §7]

## 3. Screen by role matrix

`O` means use permitted. `△` means the listed read-only condition. `X` means unavailable, with menu omission or disabled presentation as the URS states. All non-`X` access is still checked in the route handler and API from the server session role. [URS §6.3, URS-F-122]

| Screen | Function | ADMIN | TESTER | APPROVER | Related URS |
|---|---|---|---|---|---|
| 로그인 | 로그인 및 로그아웃 | O | O | O | URS-F-123, URS-F-126 to URS-F-133 |
| 메인 | 대시보드 조회, 상태별 재고 목록 조회 | O | O | O | URS-F-073 to URS-F-075 |
| 기준정보 | 품목, 제조사 및 보관위치 기준정보 조회 | O | △ 조회만 | △ 조회만 | URS-F-014 |
| 기준정보 | 기준정보 등록, 수정 (수정 사유 기록), 활성 또는 비활성 관리 | O | X | X | URS-F-001, URS-F-010 to URS-F-012 |
| 입고등록 | 신규 입고 등록, 임시저장 및 수정 (본인 임시저장 기록), 승인요청 | X (메뉴 표시, 비활성) | O | X | URS-F-016 to URS-F-033 |
| 입고등록 | 반려된 본인 입고 기록의 수정 후 재승인요청 | X | O | X | URS-F-045 |
| 승인관리 | 승인요청 내역 및 상세내용 조회 | O 조회만 | △ 본인 요청만 | O | URS-F-034 to URS-F-036 |
| 승인관리 | 입고, 재고조정 및 폐기 요청의 승인 또는 반려 전자서명 (비밀번호 재입력, 반려 사유 기록) | X | X | O | URS-F-037 to URS-F-047, URS-F-095, URS-F-101 |
| 재고조회 | 재고 목록 조회, 조건 검색, Lot 상세 조회 | O | O | O | URS-F-104 to URS-F-109 |
| 사용등록 | 승인완료 Lot의 개봉 처리 및 사용등록 | X | O | X | URS-F-048 to URS-F-072, URS-F-051 |
| 사용등록 | 본인 사용기록의 무효 처리 (무효 사유 기록) | X | O | X | URS-F-070 to URS-F-072 |
| 재고조정/폐기 | 재고조정 및 폐기 요청 등록, 처리상태와 결과 확인 | △ 조회만 | O | △ 조회만 | URS-F-089 to URS-F-103 |
| 알람 | 유효기간 및 개봉 후 사용기한 임박, 만료 알림 조회 | O | O | O | URS-F-080 to URS-F-083 |
| 관리대장 | 시약 및 표준품 관리대장 조회, 출력, Excel 저장 | O | O | O | URS-F-110 to URS-F-113 |
| 라벨 출력 | 라벨 미리보기 | O | O | O | URS-F-114 to URS-F-117 |
| 라벨 출력 | 라벨 출력 | X | O | X | URS-F-114 to URS-F-117 |
| 비밀번호 변경 | 본인 비밀번호 변경 | O | O | O | URS-F-126 to URS-F-129 |
| 감사추적 | 이력 조회 (행위자, 기간, 행위유형, 관리번호 조건) | O | O | O | URS-F-146 |
| 감사추적 | 감사추적 보고서 출력 | O | X | O | URS-F-146 |
| 관리자 설정 | 계정 등록 및 역할 지정, 활성 또는 비활성 변경, 잠금 해제, 비밀번호 초기화 (임시 비밀번호 부여) | O | X | X | URS-F-120 to URS-F-125, URS-F-130 |
| 사용자 정보 | 실습 참여자 정보 출력 화면 | O | O | O | URS §6.2 |
| 창고 모니터링 | 창고, Rack, 열(Column) 및 단(Level)별 보관현황 시각화 조회 | O | O | O | URS-F-150 to URS-F-155 |
| 창고 모니터링 | 품목명, Lot No. 또는 관리번호 검색을 통한 현재 보관위치 조회 | O | O | O | URS-F-154, URS-F-155 |
| 창고 모니터링 | 특정 보관위치의 시약 및 표준품 Lot 상세정보 조회 | O | O | O | URS-F-152, URS-F-153 |
| 창고 모니터링 | Lot별 보관위치 이동이력 조회 | O | O | O | URS-F-157 |
| 창고 모니터링 | 승인완료 Lot의 보관위치 변경 등록 | X | O | X | URS-F-156, URS-F-157 |

The four storage-monitoring function rows after the first one are missing a repeated screen cell in the converted URS table. They are represented above as `창고 모니터링` because the preceding row establishes that screen. This is a source-formatting issue, not a new requirement. [URS §6.3]

### 3.1 Access-control behavior

1. Side navigation filters screens from the server session role and the matrix above. A `△` user gets a view-only variant, not mutable controls. [URS §6.3, design.md §5.2]
2. The page loader and every `/api/*` route must independently check the authenticated role. Hidden or disabled client controls are never authorization evidence. [URS-F-122, AGENTS.md §7]
3. For an unauthorized page or feature attempt, the client displays the following URS requirement verbatim: "권한이 없는 화면 또는 기능에 접근을 시도하면 접근이 차단되고 안내 메시지가 표시된 후 메인 화면으로 이동한다." The API returns a non-success authorization result without changing data; the page shows the error banner and redirects to `메인`. [URS §6.3]
4. The visible banner text `접근 권한이 없습니다. 메인 화면으로 이동합니다.` is `URS 근거 없음, 기본값`. It gives the required notice without inventing a new role rule.
5. A `TEMPORARY` or `EXPIRED` password state overrides the role matrix. Only `비밀번호 변경`, logout, and session identity are reachable until password change succeeds. [URS-F-126, URS-F-129]
6. `INACTIVE`, `LOCKED`, invalidated, or idle sessions cannot reach any role-protected page or API. A 15-minute idle decision occurs on the server, which invalidates the server session before the response. [URS-F-123, URS-F-130 to URS-F-133]

## 4. Master data and related record bindings

All tabs use snake_case headers, first column `id`, string storage values, ISO stored timestamps, and no physical row deletion. Updates use the row `id`; state change keeps the original row and records the reason in 감사추적. [URS-F-012, URS-F-123, URS-F-140, docs/SHEETS_SPEC.md §1]

### 4.1 `item_master` (`품목 기준정보`)

| Key | Korean label | Required | Format or server rule | State and evidence |
|---|---|---:|---|---|
| `id` | 내부 ID | Yes | Server-generated immutable ID. | URS 근거 없음, 기본값; docs/SHEETS_SPEC.md §1 |
| `item_code` | 품목코드 | Yes | Server-generated immutable sequential code: reagent `RGT-0001` form or standard `STD-0001` form. | URS-F-006, URS-F-007 |
| `item_type` | 품목유형 | Yes | Select one of `시약`, `표준품`. | URS-F-002 |
| `detail_type` | 상세구분 | Yes | When `시약`, select `표준시약` or `일반시약`; when `표준품`, select `RS`, `IRS`, `WS`, or `HPRS`. | URS-F-003, URS-F-004 |
| `item_name` | 품목명 | Yes | Nonblank text. It is selected from master data, never typed as a free item name in receipt registration. | URS-F-005, URS-F-017 |
| `default_uom` | 기본 UOM | Yes | Select `mg`, `g`, `kg`, `μL`, `mL`, `L`, or `EA`. | URS-F-008, URS-F-025 |
| `storage_condition` | 보관조건 | Yes | Select `실온(15~25℃)`, `냉장(2~8℃)`, `냉동(-20℃ 이하)`, or `기타`. | URS-F-009 |
| `storage_condition_detail` | 보관조건 상세내용 | Conditional | Required nonblank text only when `storage_condition = 기타`; empty otherwise. | URS-F-009 |
| `msds_reference` | MSDS 자료 | No | Reference or stored-file metadata; the transport and file type are not specified. | URS-F-015 |
| `min_opened_total` | 동일 품목 총 개봉 수량 기준 | No | Nonnegative quantity in `default_uom`; control semantics require the implementation decision from the owner of URS-F-050. | URS-F-050 |
| `status` | 상태 | Yes | `ACTIVE` = `활성`, `INACTIVE` = `비활성`. New records default to `ACTIVE`. | URS-F-001, URS-F-013, URS 근거 없음, 기본값 for initial state |
| `created_at`, `created_by_user_id`, `updated_at`, `updated_by_user_id` | 생성 및 변경 정보 | Yes | Server-generated ISO timestamp and current-session user ID. Read-only to clients. | URS-F-136, AGENTS.md §7 |
| `change_reason` | 수정사유 | Yes on every edit | Required nonblank text for item edit and item state transition; retain in audit rather than overwriting prior reasons. | URS-F-012, AGENTS.md §7 |

`INACTIVE` items are retained and shown in existing records, but are excluded from new receipt choices. `ACTIVE` and `INACTIVE` describe selectability and must not be conflated with a lot's `미개봉`, `개봉`, `소진`, `만료`, or `폐기` inventory states. [URS-F-013, URS-D-005]

### 4.2 `manufacturer_master` (`제조사 기준정보`)

| Key | Korean label | Required | Format or server rule | State and evidence |
|---|---|---:|---|---|
| `id` | 내부 ID | Yes | Server-generated immutable ID. | URS 근거 없음, 기본값; docs/SHEETS_SPEC.md §1 |
| `manufacturer_name` | 제조사명 | Yes | Nonblank text. Unique-name enforcement is a usability default, not a URS rule. | URS-F-010; URS 근거 없음, 기본값 for uniqueness |
| `status` | 상태 | Yes | `ACTIVE` = `활성`, `INACTIVE` = `비활성`; new records default to `ACTIVE`. | URS-F-010, URS 근거 없음, 기본값 for initial state |
| `created_at`, `created_by_user_id`, `updated_at`, `updated_by_user_id` | 생성 및 변경 정보 | Yes | Server-generated and read-only. | URS-F-136, AGENTS.md §7 |
| `change_reason` | 상태 변경 사유 | Yes on state change | Required for the non-delete state transition by harness rule. | AGENTS.md §7, URS 근거 없음, 기본값 |

`INACTIVE` manufacturers cannot appear in a new receipt selector. The receipt retains its manufacturer snapshot after later inactivation. [URS-F-013, URS-F-023]

### 4.3 `storage_location_master` (`보관위치 기준정보`)

| Key | Korean label | Required | Format or server rule | State and evidence |
|---|---|---:|---|---|
| `id` | 내부 ID | Yes | Server-generated immutable ID. | URS 근거 없음, 기본값; docs/SHEETS_SPEC.md §1 |
| `location_name` | 보관위치명 | Yes | Nonblank text. Unique-name enforcement is a default. | URS-F-011; URS 근거 없음, 기본값 for uniqueness |
| `warehouse` | 창고 | No | Text hierarchy component. | URS-F-150 |
| `rack` | Rack | No | Text hierarchy component. | URS-F-150 |
| `column` | 열(Column) | No | Text hierarchy component. | URS-F-150 |
| `level` | 단(Level) | No | Text hierarchy component. | URS-F-150 |
| `status` | 상태 | Yes | `ACTIVE` = `활성`, `INACTIVE` = `비활성`; new records default to `ACTIVE`. | URS-F-011, URS 근거 없음, 기본값 for initial state |
| `created_at`, `created_by_user_id`, `updated_at`, `updated_by_user_id` | 생성 및 변경 정보 | Yes | Server-generated and read-only. | URS-F-136, AGENTS.md §7 |
| `change_reason` | 상태 변경 사유 | Yes on state change | Required for the non-delete state transition by harness rule. | AGENTS.md §7, URS 근거 없음, 기본값 |

`INACTIVE` locations cannot appear in new receipt selectors, while existing receipt and lot records retain the historical location. Location master availability is separate from later lot-movement history. [URS-F-013, URS-F-024, URS-F-157]

### 4.4 `user_account`, `password_history`, and `auth_session`

| Entity and key | Korean label | Required | Format or server rule | Evidence |
|---|---|---:|---|---|
| `user_account.id` | 내부 ID | Yes | Server-generated immutable ID. | docs/SHEETS_SPEC.md §1 |
| `user_account.user_id` | 사용자 ID | Yes | Nonblank unique text. Duplicate creation must fail at the server. | URS-F-121 |
| `user_account.name` | 성명 | Yes | Nonblank text; required to record electronic-signature actor names. | URS-F-039, URS-F-046 |
| `user_account.role` | 역할 | Yes | `ADMIN`, `TESTER`, or `APPROVER` only. | URS-F-120 |
| `user_account.status` | 계정 상태 | Yes | `ACTIVE` or `INACTIVE`. | URS-F-123 |
| `user_account.lock_state` | 잠금 상태 | Yes | `UNLOCKED` or `LOCKED`. | URS-F-130 |
| `user_account.failed_login_count` | 연속 로그인 실패 횟수 | Yes | Integer 0 to 5, changed atomically by the server. | URS-F-130 |
| `user_account.password` | 비밀번호 | Yes | Server-only current password value. It is never returned by list, detail, session, or audit routes and is always masked in UI inputs. | URS-F-125, URS-F-134, AGENTS.md §7 |
| `user_account.password_state` | 비밀번호 상태 | Yes | `TEMPORARY`, `CURRENT`, or `EXPIRED`. | URS-F-125, URS-F-126, URS-F-129 |
| `user_account.must_change_password` | 비밀번호 변경 필요 | Yes | Boolean string. True for creation and reset. | URS-F-126 |
| `user_account.password_changed_at` | 비밀번호 변경일시 | Yes after a normal password is stored | Server ISO time used for the 90-day expiry check. | URS-F-129 |
| `user_account.created_at`, `updated_at` | 생성 및 변경 일시 | Yes | Server ISO time. | URS-F-136 |
| `password_history.user_id` | 사용자 ID | Yes | References `user_account.user_id`. | URS-F-128 |
| `password_history.password_value` | 이전 비밀번호 값 | Yes | Server-only value. Never returned by list/detail/session/audit routes. Keep last five normal values. | URS-F-128, URS-F-134, AGENTS.md §7 |
| `password_history.changed_at` | 변경일시 | Yes | Server ISO timestamp. | URS-F-129 |
| `auth_session.id` | 세션 ID | Yes | Random server-generated identifier held in an httpOnly cookie, never in local or session storage. | URS-F-131, AGENTS.md §7 |
| `auth_session.user_id`, `created_at`, `last_activity_at`, `invalidated_at`, `invalidated_reason` | 세션 정보 | Yes except invalidation fields before invalidation | Server-only session control fields. `invalidated_reason` is `LOGOUT`, `IDLE_TIMEOUT`, `ACCOUNT_INACTIVE`, or `PASSWORD_RESET` as applicable. | URS-F-123, URS-F-131 to URS-F-133 |

### 4.5 Receipt selector, field snapshots, and opening record bindings

The receipt and opening records are owned by the core-record implementation, but their master-data and current-session inputs must use this contract.

| Record key | Korean label | Required | Server behavior | Evidence |
|---|---|---:|---|---|
| `receipt.item_id` | 품목 기준정보 | Yes | `TESTER` selects only an `ACTIVE` `item_master` row. Reject an unknown or inactive ID. | URS-F-016 |
| `receipt.item_type`, `receipt.detail_type`, `receipt.item_name`, `receipt.uom`, `receipt.storage_condition` | 품목 자동 표시 정보 | Yes | Populate from the selected item master and make read-only in the UI. The server ignores or rejects a client attempt to overwrite the master-derived values. Snapshot values are retained with the receipt. | URS-F-017, URS-F-018, URS-F-025 |
| `receipt.manufacturer_id`, `receipt.manufacturer_name` | 제조사 | Yes | Select only an `ACTIVE` manufacturer. Store the selected reference and immutable display snapshot. | URS-F-023, URS-F-013 |
| `receipt.storage_location_id`, `receipt.storage_location_name` | 보관위치 | Yes | Select only an `ACTIVE` storage location. Store the selected reference and immutable display snapshot. | URS-F-024, URS-F-013 |
| `lot.opened_at` | 개봉일시 | Yes after opening | Do not accept from the client. Set from server current time only when opening succeeds. | URS-F-051 |
| `lot.opened_by_user_id`, `lot.opened_by_name` | 개봉 사용자 | Yes after opening | Do not accept from the client. Set from the authenticated current session only. | URS-F-051 |

Opening must be a one-way server action. It must validate the selected lot's eligibility through the core-record rules, write the automatic opening fields once, retain them permanently, and add the audit event in the same request. A client cannot supply another user ID, name, or opening time. [URS-F-048 to URS-F-055, URS-F-051, AGENTS.md §7]

## 5. Server interfaces and blocking rules

Each data page and route handler must use `dynamic = "force-dynamic"`, `revalidate = 0`, and `runtime = "nodejs"`. Client fetches use `/api/*` and `cache: "no-store"`; Google Sheets is never called from the client. All write handlers authorize the server session, re-read relevant records, validate rules, write only after passing validation, and write 감사추적. User, master, receipt, opening, and audit rows are read from the persistent data store on a new page load or new login, never from browser storage, so their stored values survive refresh, logout/login, and application restart. [URS-F-140, AGENTS.md §7, docs/SHEETS_SPEC.md §3]

| Interface | Allowed roles | Required server checks and result | Evidence |
|---|---|---|---|
| `GET /api/master/items`, `GET /api/master/manufacturers`, `GET /api/master/storage-locations` | `ADMIN`, `TESTER`, `APPROVER` | Read-only access. Receipt-option queries filter to `ACTIVE`; historical detail queries may include `INACTIVE`. Do not return passwords or administrative mutation controls. | URS-F-014, URS-F-016, URS-F-023, URS-F-024 |
| `POST /api/master/items` | `ADMIN` | Authorize `ADMIN`; validate all item fields and generate immutable code. Append with `ACTIVE` default and audit. | URS-F-001, URS-F-002 to URS-F-009 |
| `PATCH /api/master/items/:id` | `ADMIN` | Authorize `ADMIN`; require `change_reason`; preserve immutable `id` and `item_code`; validate conditional fields and audit before/after/reason. | URS-F-007, URS-F-012 |
| `POST` or `PATCH /api/master/manufacturers`, `/api/master/storage-locations` | `ADMIN` | Authorize `ADMIN`; create or switch `ACTIVE`/`INACTIVE` only. Reject physical delete. Require state-change reason by harness rule and audit before/after/reason. | URS-F-010, URS-F-011, AGENTS.md §7 |
| `GET /api/master/receipt-options` | `TESTER` | Return selectable active item, manufacturer, and location rows only. A receipt POST must repeat the same active-state checks because the options response can be stale. | URS-F-016 to URS-F-018, URS-F-023 to URS-F-025 |
| `POST /api/lots/:id/open` | `TESTER` | Authorize `TESTER`; revalidate lot eligibility and no prior opening; set opening timestamp and actor from server session; reject client-supplied automatic values. | URS-F-048 to URS-F-055, URS-F-051 |
| `POST /api/admin/users`, `PATCH /api/admin/users/:id` | `ADMIN` | Authorize `ADMIN`; enforce unique ID and role enum; create or change account state; invalidate active sessions when required. Read APIs exclude password data. | URS-F-120 to URS-F-125, URS-F-130 |
| `POST /api/admin/users/:id/unlock`, `POST /api/admin/users/:id/reset-password` | `ADMIN` | Unlock only locked accounts and reset the count. Password reset creates temporary restricted access and invalidates target sessions. | URS-F-125, URS-F-130 |
| `POST /api/auth/login` | Unauthenticated | Check known account, `ACTIVE`, `UNLOCKED`, and password; atomically count failures; create a session on success. Responses reveal no stored password. | URS-F-123, URS-F-130, URS-F-134 |
| `POST /api/password/change` | Current authenticated user | Allow temporary, current, or expired session; apply complexity, five-password history, and password-state update for the current session user only. Reject a cross-user target. | URS-F-126 to URS-F-129 |
| `POST /api/auth/logout` | Current authenticated user | Invalidate the current server session immediately and clear the cookie. | URS-F-132, URS-F-133 |

## 6. Required audit events

Audit values must identify the actor, action, target, server timestamp, before value, after value, and reason where applicable. They must never contain a password, temporary password, session token, or raw password history. [URS-F-141 to URS-F-145, AGENTS.md §7]

| Event | Actor and target | Before and after or required reason | Evidence |
|---|---|---|---|
| `LOGIN_SUCCESS`, `LOGIN_FAILURE`, `ACCOUNT_LOCK`, `ACCOUNT_UNLOCK`, `LOGOUT`, `AUTO_LOGOUT` | Attempted or authenticated user and account/session target | State, failure count, lock state, and invalidation reason only. Never password input. | URS-F-130 to URS-F-133, URS-F-141 |
| `USER_CREATE`, `USER_ROLE_CHANGE`, `USER_ACTIVATE`, `USER_DEACTIVATE` | `ADMIN`, user account target | Account fields except password values; include reason for activation or deactivation. | URS-F-120, URS-F-123, URS-F-141 |
| `PASSWORD_RESET`, `PASSWORD_CHANGE`, `PASSWORD_EXPIRED` | Acting `ADMIN` or account owner, user target | Password state and timestamp only. No current, temporary, or historical password value. | URS-F-125 to URS-F-129, URS-F-141 |
| `ITEM_CREATE`, `ITEM_UPDATE`, `ITEM_ACTIVATE`, `ITEM_DEACTIVATE` | `ADMIN`, item target | Full permitted before/after values; item edit reason is mandatory. | URS-F-001, URS-F-012, URS-F-142 |
| `MANUFACTURER_CREATE`, `MANUFACTURER_ACTIVATE`, `MANUFACTURER_DEACTIVATE` | `ADMIN`, manufacturer target | State and non-secret field values with required state-change reason. | URS-F-010, URS-F-142, AGENTS.md §7 |
| `STORAGE_LOCATION_CREATE`, `STORAGE_LOCATION_ACTIVATE`, `STORAGE_LOCATION_DEACTIVATE` | `ADMIN`, location target | State and non-secret field values with required state-change reason. | URS-F-011, URS-F-142, AGENTS.md §7 |
| `LOT_OPEN` | Current `TESTER`, lot target | Opening fields before blank and after current server timestamp plus current actor; no client-supplied time or actor. | URS-F-051, URS-F-143 |
| `ACCESS_DENIED` | Authenticated or anonymous caller and requested route | Requested role or password-state gate, denied route, and no data mutation. | URS-F-122, URS 근거 없음, 기본값 |

## 7. Supplemental environment and lifecycle requirements

| Clause | Implementation-ready requirement | Evidence |
|---|---|---|
| URS-E-001 | Run as a web application on an internet-connected classroom PC in a current web browser. Every user authenticates using an individual account, represented by the seed-account defaults until actual URS account data exists. Record actual Google Sheets and browser tests as environment verification, not as fabricated evidence. | URS-E-001 |
| URS-N-002 | In normal classroom network conditions, target completion within five seconds for login, inventory-list read, and detail-page transition. This is a performance target; measure it during environment smoke instead of treating an unexecuted target as pass. | URS-N-002 |
| URS-L-002 | Record that a user has completed role and function training before system use. Add a `user_training` entity with `id`, `user_id`, `role`, `training_topic`, `completed_at`, `recorded_by_user_id`, and `status`; `COMPLETED` = `이수완료` and `NOT_COMPLETED` = `미이수` are `URS 근거 없음, 기본값`. Exact topic taxonomy and UI are also defaults. Do not fabricate a real person's training record. The orchestrator must choose whether educational fixture accounts receive clearly labelled mock records or are blocked until a trainer records completion. | URS-L-002 |

## 8. Conflicts, gaps, and orchestrator decisions requested

1. **URS-F-119 wording conflict.** `슈퍼바이저 이상` is not a defined role and the clause does not name a protected operation. Use §6.3 as the immediate enforcement rule. The orchestrator should record this interpretation in `DECISIONS.md`.
2. **No URS account roster.** The role fixtures in §2.2 are necessary for a runnable build but are `URS 근거 없음, 기본값`. The orchestrator should record the three fixture IDs and names in `DECISIONS.md` and `PLAN.md`.
3. **Initial-password tension.** The fixed `1234` initial password does not satisfy the 12-character policy. It is usable only as a temporary first-login value with the URS-F-126 feature gate. The next password must satisfy URS-F-127 and URS-F-128.
4. **Manufacturer and location field definitions.** URS-F-010 and URS-F-011 require registration and active/inactive management but do not define names, identifiers, or uniqueness. This specification requires a nonblank name and proposes name uniqueness as `URS 근거 없음, 기본값`.
5. **Storage-monitoring matrix formatting.** Four §6.3 continuation rows omit the screen column in the converted source. They have been normalized under `창고 모니터링`; no permission was changed.
6. **Training enforcement detail.** URS-L-002 requires training completion and its record but gives no role, screen, workflow, or seed rule. The proposed `user_training` data model needs an orchestrator decision before code ownership is fixed.

## 9. Clause coverage

Primary assigned clauses: URS-F-001, URS-F-010, URS-F-011, URS-F-012, URS-F-014, URS-F-016, URS-F-017, URS-F-018, URS-F-023, URS-F-024, URS-F-025, URS-F-051, URS-F-119, URS-F-120, URS-F-121, URS-F-122, URS-F-123, URS-F-125, URS-F-126, URS-F-127, URS-F-128, URS-F-129, URS-F-130, URS-F-131, URS-F-132, URS-F-133, and URS-F-140.

Supplemental clauses owned by analyzer-a in the current status inventory: URS-E-001, URS-N-002, and URS-L-002. Dependent clauses from other analysis ownership are cited only where their field, screen, state, or audit contract is required to implement the assigned scope.
