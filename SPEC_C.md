# SPEC C: Data Integrity, Audit Trail, Persistence, and Supplemental Requirements

## 1. Scope and implementation boundary

This specification is the implementation handoff for `URS-F-141`, `URS-F-142`, `URS-F-143`, `URS-F-145`, `URS-F-146`, `URS-F-147`, `URS-F-148`, `URS-F-149`, and every Section 7.2 through 7.8 supplemental requirement. `URS-F-144` is a cross-cutting audit-field dependency and is specified where necessary, but is not claimed as this role's assigned functional clause.

All application reads and writes must flow through a Next.js server `/api/*` route. Every route handler and data page must export `dynamic = "force-dynamic"`, `revalidate = 0`, and `runtime = "nodejs"`. The browser must use `fetch(..., { cache: "no-store" })`, must not call Google Sheets directly, and must not store business data in `localStorage` or `sessionStorage`. [URS-T-002, URS-T-003, URS-I-001]

The Google Sheet is the persistent system of record. One sheet tab is one table, every table has `id` as its first header, and all existing headers remain unchanged. The shared `lib/sheets.ts` contract is used only through `getRows`, `appendRow`, `updateRowById`, and `ensureTab`; it must not be changed. [URS-D-002, URS-T-002]

## 2. Audit trail data model and immutability

The `AUDIT` tab must have this exact header order:

```text
id,category,actor_id,actor_name,role,action,target,before_value,after_value,reason,timestamp_kst
```

| Field | Stored value and control | Requirement |
| --- | --- | --- |
| `id` | Server-generated immutable audit ID. It is never supplied by a client. | URS-F-144 dependency, URS-F-145, URS-F-149 |
| `category` | `SECURITY` or `DATA`. | URS-F-141 to URS-F-143 |
| `actor_id` | Authenticated user ID. Use `UNKNOWN` only for an unknown-login attempt and `SYSTEM` only for the seed/bootstrap process. | URS-F-141, URS-F-144 dependency |
| `actor_name` | Name snapshot at the event time, retained even if the account is later inactive. `UNKNOWN` is permitted for an unknown-login attempt. | URS-F-141, URS-D-005 |
| `role` | Role snapshot at the event time: `ADMIN`, `TESTER`, `APPROVER`, or `SYSTEM` for seed/bootstrap. | URS-F-141, URS-F-144 dependency |
| `action` | One event code from the event catalogue below. It is server-selected, never free text from the client. | URS-F-141 to URS-F-143, URS-F-147 |
| `target` | Stable filterable identity in the form `ENTITY:<id>` and, for a Lot or transaction, append `|management_number:<value>`. For a data export include `|data_kind:<value>`. | URS-F-144 dependency, URS-F-146, URS-F-148, URS-D-004 |
| `before_value` | Compact JSON snapshot of only changed business fields before the action. Use `{}` for a new record or a non-data-changing security event. Do not store password text, password hash, token, cookie, private key, or service-account data. | URS-F-144 dependency, URS-F-142, URS-F-143, URS-F-134 |
| `after_value` | Compact JSON snapshot after the action. An electronic-signature decision includes signer ID, signer name, signature timestamp, and `Approved` or `Rejected` meaning. An export includes data kind and canonical filters. | URS-F-142, URS-F-143, URS-F-148 |
| `reason` | Required or blank according to the matrix in section 4. It contains a validated business reason, never a password or secret. | URS-F-144 dependency |
| `timestamp_kst` | Server-generated ISO 8601 datetime with `+09:00` offset. It is formatted for screen and print through `lib/kst.ts` as `YYYY-MM-DD HH:mm:ss (KST)`. | URS-F-139, URS-D-001, URS-T-004 |

`AUDIT` is append-only. No audit API, UI action, or seed routine may call `updateRowById` on `AUDIT`, provide an edit/delete button, or expose an edit/delete route for an audit row. Any role, including `ADMIN`, is denied. The server denies the request and records `SEC_PERMISSION_DENIED` where the actor is known. [URS-F-145, URS-F-149]

The audit list is readable by `ADMIN`, `TESTER`, and `APPROVER`. Its server query accepts the simultaneous filters `actor_id`, `from_kst`, `to_kst`, `action`, and `management_number`; an omitted filter means all values. `ADMIN` and `APPROVER` alone may produce the filtered 감사추적 report. The print header must include report title, report user, report timestamp, and applied filters. [URS-F-146]

## 3. Audit event catalogue

Each entry is written by the server after authentication, authorization, and validation have determined the outcome. A successful business change is not reported to the client unless the business write and its required audit write both succeed. When a storage error makes the final outcome uncertain, the route returns an identifiable error rather than a success banner. [URS-I-002]

### 3.1 SECURITY events

| Code | When it is written | Required `target`, before/after, and reason content | Requirement |
| --- | --- | --- | --- |
| `SEC_LOGIN_SUCCESS` | Credentials, active status, and lock state pass; write before issuing the session cookie. | `USER:<id>`; after includes `result: success`, active role, and session issue time; reason blank. | URS-F-141 |
| `SEC_LOGIN_FAILURE` | Every failed credential, inactive, or locked login attempt. | Known target is `USER:<id>` otherwise `USER:UNKNOWN`; before/after include only attempt count and result code, never submitted password; reason is `invalid_credentials`, `inactive_account`, or `locked_account`. | URS-F-141, URS-I-002 |
| `SEC_ACCOUNT_LOCKED` | The fifth consecutive failed password attempt locks the account. | `USER:<id>`; before/after include failed count and account status; reason `five_consecutive_login_failures`. | URS-F-141 and the related control in URS-F-130 |
| `SEC_LOGOUT` | User selects logout and the server invalidates the session. | `USER:<id>`; after includes `logout_type: manual`; reason blank. | URS 근거 없음, 기본값. Supports session evidence for URS-F-133. |
| `SEC_AUTO_LOGOUT` | A request finds that the 15-minute inactivity limit has elapsed and invalidates the session. | `USER:<id>`; after includes `logout_type: inactivity`; reason `15_minute_inactivity`. | URS 근거 없음, 기본값. Supports URS-F-131. |
| `SEC_PERMISSION_DENIED` | A valid session calls a route without the required role, including an attempted AUDIT edit/delete. | Target is the route or protected entity; before includes actor role, after includes required roles; reason `role_not_authorized`. | URS 근거 없음, 기본값. Supports URS-F-122, URS-F-145, and URS-F-149. |
| `SEC_USER_CREATED` | `ADMIN` creates a user account. | `USER:<id>`; before `{}`; after includes user ID, name, assigned role, status, and temporary-password flag, never the password. | URS-F-141 |
| `SEC_USER_STATUS_CHANGED` | `ADMIN` activates or deactivates an account. | `USER:<id>`; before/after include only status; reason required for deactivation by this specification. | URS-F-141, URS-D-005 |
| `SEC_ROLE_CHANGED` | `ADMIN` changes a user's role. | `USER:<id>`; before/after include role; reason required. | URS-F-141 |
| `SEC_PASSWORD_CHANGED` | A user successfully changes their own password. | `USER:<id>`; before/after contain `password_changed: true`, password-history count, expiration basis, and `must_change_password` status only. | URS-F-141, URS-F-134 |
| `SEC_PASSWORD_RESET` | `ADMIN` assigns a temporary password. | `USER:<id>`; after contains `temporary_password_assigned: true` and `must_change_password: true`, never the temporary value. Reason required. | URS-F-141, URS-F-134 |
| `SEC_ACCOUNT_UNLOCKED` | `ADMIN` clears a locked account. | `USER:<id>`; before/after include lock status and failed count; reason required. | URS-F-141 |

### 3.2 DATA events

| Code | When it is written | Required `target`, before/after, and reason content | Requirement |
| --- | --- | --- | --- |
| `DATA_MASTER_CREATED` | `ADMIN` creates an item, manufacturer, or location record. | Target names entity and ID; after is the complete initial non-secret record; reason blank. | URS-F-142, URS-D-002 |
| `DATA_MASTER_UPDATED` | `ADMIN` changes a master record. | Target names entity and ID; before/after include changed fields only; reason required. | URS-F-142 and related control in URS-F-012 |
| `DATA_MASTER_STATUS_CHANGED` | `ADMIN` activates or inactivates an item, manufacturer, or location. | Before/after include status; reason required for inactivation by this specification. Existing Lot references are not changed. | URS-F-142, URS-D-005 |
| `DATA_RECEIPT_SAVED` | `TESTER` saves a new `임시저장(Draft)` receipt or changes their permitted draft/rejected receipt. | `LOT:<lot-id>|management_number:<number>`; before/after include receipt fields and approval state; reason is required for a rejected-record correction, otherwise blank. | URS-F-142, URS-D-002 |
| `DATA_RECEIPT_APPROVAL_REQUESTED` | Valid receipt is submitted. | Lot target; before/after include approval state, requestor, and request timestamp; reason blank. | URS-F-142 |
| `DATA_RECEIPT_APPROVED_ESIGN` | `APPROVER` password verification succeeds and approves a receipt. | Lot target; before/after include approval state, stock initialisation, and the full electronic-signature metadata with meaning `Approved`; reason blank. One combined event fulfils both approval and electronic-signature traceability. | URS-F-142 |
| `DATA_RECEIPT_REJECTED_ESIGN` | `APPROVER` password verification succeeds and rejects a receipt. | Lot target; before/after include approval state, rejection reason, and signature metadata with meaning `Rejected`; reason required and equals the rejection reason. | URS-F-142 |
| `DATA_LOT_OPENED` | Eligible approved Lot is opened by `TESTER`. | Lot target; before/after include inventory status, opened timestamp, opener, opened-use expiry, and actual usable expiry. | URS-F-143 |
| `DATA_USAGE_REGISTERED` | Eligible open Lot receives one use record. | `USAGE:<id>|management_number:<number>`; before/after include use quantity, UOM, use content, and stock before/after. | URS-F-143, URS-D-003, URS-D-004 |
| `DATA_USAGE_INVALIDATED` | Original `TESTER` invalidates their use record. | Usage plus Lot target; before/after include `무효(Invalid)` status, original record ID, invalidator, and invalidation timestamp; reason required. This action must not alter stock. | URS-F-143 |
| `DATA_ADJUSTMENT_REQUESTED` | `TESTER` requests inventory adjustment. | Adjustment and Lot target; before/after include stock before, requested stock after, UOM, and request status; reason required. | URS-F-143, URS-D-003 |
| `DATA_ADJUSTMENT_APPROVED_ESIGN` | `APPROVER` signs approval of an adjustment. | Target includes management number; before/after include actual stock before/after, requestor, approver, approval timestamp, and signature meaning `Approved`; reason is the adjustment reason. | URS-F-143 |
| `DATA_ADJUSTMENT_REJECTED_ESIGN` | `APPROVER` signs rejection of an adjustment. | Before/after include unchanged current stock, rejection state, signature meaning `Rejected`, and rejection reason; reason required. | URS-F-143 |
| `DATA_DISPOSAL_REQUESTED` | `TESTER` requests disposal. | Disposal and Lot target; before/after include current stock, request status, and disposal reason; reason required. | URS-F-143 |
| `DATA_DISPOSAL_APPROVED_ESIGN` | `APPROVER` signs disposal approval. | Before/after include inventory status `폐기(Disposed)`, stock consequence, signature metadata with meaning `Approved`, and disposal reason. | URS-F-143 |
| `DATA_DISPOSAL_REJECTED_ESIGN` | `APPROVER` signs disposal rejection. | Before/after include restored pre-request inventory state, signature meaning `Rejected`, and rejection reason; reason required. | URS-F-143 |
| `DATA_EXPORT` | A successful authorized request downloads inventory, use history, or ledger data in an external-file format. The audit row is persisted before the file response begins. | `EXPORT:<id>|data_kind:<inventory|usage_history|ledger>` and management number where filtered; after includes `data_kind`, `format`, row count, requester ID, `filters`, and generated timestamp. | URS-F-147, URS-F-148 |
| `DATA_PRINT` | A UI `PrintButton` has successfully registered a requested ledger, label, or audit-report print before `window.print()` is opened. | Target identifies print type and any Lot or report filter; after includes print title and canonical filters; reason blank. | URS 근거 없음, 기본값. Required by the design print control. |
| `SYSTEM_SEED_INITIALIZED` | First idempotent seed call inserts required baseline data. | Target `SYSTEM:SEED`; after includes inserted entity counts only, never credentials; reason `initial_training_seed`. Do not add this event for an idempotent no-op. | URS 근거 없음, 기본값. Supports URS-D-002 and URS-E-001. |

## 4. Reason and value rules

| Action family | Reason rule | Server validation |
| --- | --- | --- |
| Master update | Required. | Reject blank or whitespace-only reason. [URS-F-142, related URS-F-012] |
| Master or account inactivation | Required. | URS 근거 없음, 기본값. Preserve all historical references. [URS-D-005] |
| Role change, password reset, account unlock | Required. | URS 근거 없음, 기본값. Never retain a password in the reason. [URS-F-141] |
| Receipt rejection or rejected-receipt correction | Rejection reason required. Correction reason required by this specification. | Reject blank reason. [URS-F-142] |
| Usage invalidation | Required. | Reject blank reason and keep stock unchanged. [URS-F-143] |
| Adjustment request, approval, or rejection | Adjustment reason and rejection reason when applicable are required. | Reject blank reason; store stock before/after only after server calculation. [URS-F-143] |
| Disposal request, approval, or rejection | Disposal reason and rejection reason when applicable are required. | Reject blank reason. [URS-F-143] |
| Export, normal login, normal logout, and successful approval | Not required. | Store `{}` or a system reason code, never user-invented filler. [URS-F-141, URS-F-147] |

Before/after snapshots use a canonical JSON object with stable keys. They contain values relevant to the event, not a whole unrelated row. A direct physical delete is never represented as an allowed action. Business invalidation is a documented status transition with a reason and a fresh audit entry. [URS-F-145, URS-F-149, URS-D-005]

## 5. Data integrity, persistence, and server controls

### 5.1 Persistent records and retention

The following record classes must be persisted in Google Sheets and remain queryable after refresh, logout/login, browser restart, account inactivation, item inactivation, exhaustion, expiry, or disposal: users, items, manufacturers, locations, Lots/receipts, approval/rejection decisions, electronic signatures, opening events, usage events, usage invalidations, adjustment requests/decisions, disposal requests/decisions, training records, idempotency operations, and audit entries. Each transaction record contains `management_number` and its immutable record ID. [URS-D-002, URS-D-004, URS-D-005]

Suggested table responsibilities for the shared schema are below. Exact tab/header declarations belong to the orchestrator and must be used consistently by all builders.

| Table | Minimum durable data | Integrity control |
| --- | --- | --- |
| `USERS` | `id`, `user_id`, `name`, `role`, `status`, password-policy metadata, failed-login count, lock metadata, created/updated timestamps | Preserve identity and role snapshots for historical records. Never expose stored password material. |
| `ITEMS`, `MANUFACTURERS`, `LOCATIONS` | Identifier, display fields, active status, creation/change metadata | Inactivate rather than remove. Historical Lot values remain snapshotted. |
| `LOTS` or receipt table | Lot ID, `management_number`, item/manufacturer/location snapshots, inventory, UOM, approval and inventory states, all server timestamps | Unique management number. Only server-derived inventory/state patches are allowed. |
| `APPROVALS` and `E_SIGNATURES` | Target record ID, management number, decision, signer ID/name, signature meaning, signature time, reason | Append a decision/signature record. Link permanently to the target. |
| `USAGE`, `ADJUSTMENTS`, `DISPOSALS` | Record ID, management number, payload, request/decision state, stock before/after where applicable, actor and timestamp | Append transaction history. `무효(Invalid)` is a status update with required reason, not deletion. |
| `TRAINING` | User ID, role/function training title, completion date, trainer/evidence reference, status | Retain education history. [URS-L-002] |
| `IDEMPOTENCY` | Key, authenticated actor ID, action, canonical request hash, target/result ID, status, response reference, created/completed timestamps | Enables the same storage request to return the original outcome without a second record. [URS-I-003] |
| `AUDIT` | Exact section 2 header and event records | Append-only and denied from update/delete routes. [URS-F-145, URS-F-149] |

There is no URS retention duration, purge schedule, RPO, RTO, or application-managed backup requirement. The system must retain records for the life of the educational Sheet and must not claim managed backup, disaster recovery, or external-service availability controls. Those services are expressly outside the application boundary. [URS-D-005, URS-C-001]

### 5.2 Mutation sequence

Every state-changing route follows this ordered server sequence:

1. Read the httpOnly session and verify the required role on the server.
2. Validate input, ownership, current state, UOM precision, and required reason. Do not trust a disabled button or client-calculated status.
3. Check `IDEMPOTENCY` for the supplied request key. The same key, actor, action, and canonical payload returns the previously recorded result. The same key with a different payload returns `409` and changes nothing.
4. Read the current target from Sheets once, calculate timestamps, inventory, and status on the server, and build the before/after snapshot.
5. Append or patch the permitted business record, preserving original records and automatic fields.
6. Append the required `AUDIT` row in the same route. If the audit append fails, return an error and mark the operation outcome as unresolved for retry/reconciliation. Do not display success.
7. Persist the completed idempotency response and return the canonical record.

For a retry after an uncertain Sheets response, the route must first resolve by idempotency key and then by immutable natural identity such as `management_number` plus event type. It must not append a second receipt, use, adjustment, or disposal record. Google Sheets has no database transaction or unique constraint, so the implementation must document this read-check-write limitation and exercise sequential retry evidence. [URS-I-003, URS-C-001]

All automatic actor IDs, timestamps, generated IDs, management numbers, calculated stock, electronic-signature results, and status transitions are generated or revalidated on the server. They are rendered read-only in the client and are never accepted as authoritative client input. [URS-D-001, URS-D-002, URS-T-004]

### 5.3 Quantity and Lot linkage

The server uses a single quantity parser/rounder for intake, use, adjustment, and stored stock.

| UOM condition | Accepted and stored value | Error condition | Requirement |
| --- | --- | --- | --- |
| `EA` | Non-negative integer for adjustment and positive integer where an action requires a positive quantity. | Fractional value, non-numeric value, negative value, or action-specific zero. | URS-D-003 |
| Any other permitted UOM | Decimal with no more than three fractional digits. Calculated result rounds at the fourth digit and is never negative. | More than three input decimals, non-numeric value, or action-specific range violation. | URS-D-003 and related controls URS-F-026, URS-F-027, URS-F-066, URS-F-067 |

Every usage, adjustment, disposal, approval, signature, and audit target has the immutable `management_number` of the associated Lot. A screen refresh, a new login, or an app restart reads it from Sheets and must present the same stored value. [URS-D-004, URS-D-005]

## 6. API and interface specification

| Server route family | Required control | Audit result | Requirement |
| --- | --- | --- | --- |
| `/api/auth/login`, `/api/auth/logout`, password and account-management routes | Node server verifies credentials/role/status; httpOnly session only; no password echo or audit secret. Return a concrete Korean error message for failure. | SECURITY event catalogue. | URS-F-141, URS-I-001, URS-I-002, URS-E-001 |
| Master-data routes | `ADMIN` verifies change reason, applies a minimal patch, preserves prior references. | `DATA_MASTER_*`. | URS-F-142, URS-D-002, URS-D-005 |
| Receipt, submission, approval, and electronic-signature routes | Server verifies current receipt state and approver password. Signature metadata is linked to the target, not sent by the client as final data. | `DATA_RECEIPT_*`. | URS-F-142, URS-D-002 |
| Open, use, invalidate, adjustment, and disposal routes | Server loads the latest Lot, applies one status/inventory transition, checks request key, and rejects invalid states or quantities. | `DATA_LOT_OPENED`, `DATA_USAGE_*`, `DATA_ADJUSTMENT_*`, `DATA_DISPOSAL_*`. | URS-F-143, URS-D-003, URS-D-004, URS-I-003 |
| `/api/audit` and audit-report print route | All authenticated roles may query only the specified filters. Server allows report print to `ADMIN` and `APPROVER` only. No update/delete method exists. | `DATA_PRINT` for the print request. | URS-F-145, URS-F-146, URS-F-149 |
| Export route | Accepts canonical filters and data kind; validates authorization; creates file bytes; writes `DATA_EXPORT`; only then returns the download. The UI must not use a client-only CSV or Excel construction that bypasses the audit. | `DATA_EXPORT`. | URS-F-147, URS-F-148, URS-I-001 |
| `/api/seed` | Creates missing tabs/rows only. It upserts deterministic seed keys, does not overwrite human-edited rows, and returns inserted and existing counts. | `SYSTEM_SEED_INITIALIZED` only when it actually inserts baseline data. | URS-D-002, URS-E-001, URS-I-003 |

Any Google Sheets or Apps Script error is caught server-side and returned as a clear user-facing Korean banner such as `저장에 실패했습니다. 저장 완료로 처리되지 않았습니다. 다시 시도해 주세요.` The UI must retain the entered form values for a retry in component memory only, disable duplicate submit while a request is active, and must not show `저장되었습니다` until the API returns a confirmed success. [URS-I-002, URS-N-001]

## 7. KST, dates, status display, and nonfunctional behaviour

| Field class | Stored form | Screen and print form | Requirement |
| --- | --- | --- | --- |
| Audit timestamp, created/updated/processed/requested/approved/rejected/opened/used/invalidated/adjusted/disposed/signature/export/print/login/logout timestamps | ISO 8601 server value with `+09:00` offset | `YYYY-MM-DD HH:mm:ss (KST)` via `lib/kst.ts` | URS-F-139, URS-D-001, URS-T-004 |
| Receipt date, manufacturer expiry, opened-use expiry, actual usable expiry, password expiry, training completion date | KST calendar date in `YYYY-MM-DD` | `YYYY-MM-DD`; use datetime format only when the field carries a time | URS-D-001, URS-T-004 |
| Inventory and approval states | Persist the URS state code and Korean display label | Always show the text label alongside semantic colour, for example `승인대기(Pending Approval)`, `승인완료(Approved)`, `반려(Rejected)`, `미개봉(Unopened)`, `개봉(Opened)`, `소진(Exhausted)`, `만료(Expired)`, `폐기(Disposed)`, and `무효(Invalid)`. | URS-N-003 |

`lib/kst.ts` is the single display formatting utility. The server time source determines KST date boundaries and no client clock is accepted for compliance fields. A 24-hour KST display with seconds is mandatory for all system datetime values in both screen lists, detail views, audit reports, and print headers. [URS-F-139, URS-D-001, URS-T-004]

Validation errors must be field-specific, understandable, and non-technical. Examples are `입고수량은 0보다 큰 값으로 입력해야 합니다.`, `EA 단위 수량은 정수로 입력해야 합니다.`, `수량은 소수점 이하 3자리까지 입력할 수 있습니다.`, and `사유를 입력해야 합니다.` The server returns structured field errors and a status code appropriate to validation or authorization failure. [URS-N-001]

The target performance budget is five seconds or less under normal classroom-network conditions for login, inventory-list retrieval, and Lot-detail navigation. The app must avoid polling, read a tab once per request, provide a manual `새로고침` control, and record measured browser evidence during environment verification. [URS-N-002]

The supported environment is an internet-connected classroom PC with a current standard browser, including Chrome. README setup must state that Google Sheet sharing and network access are prerequisites. The app must display the education-only notice `본 시스템은 CSV 실습 교육을 위한 교육용 목업 시스템입니다.` and must not claim production GMP validation. [URS-T-001, URS-E-001, URS-C-001, URS-C-002]

## 8. Deterministic seed specification

The following seed values are defaults because the URS does not provide actual users, manufacturers, or Lots. Mark them `URS 근거 없음, 기본값` in the seed implementation and record the account-default decision centrally. Initial passwords are `1234` as mandated by the harness. The seed account must have `must_change_password: true`; the short temporary-password exception to the normal password-complexity rule requires a documented training-only decision before release.

### 8.1 Users and training records

| Tab | Natural seed key and row data | Source |
| --- | --- | --- |
| `USERS` | `seed:user:admin`: `user_id=admin`, `name=관리자`, `role=ADMIN`, `status=active`, `initial_password=1234`, `must_change_password=true`; `seed:user:tester`: `tester`, `사용자`, `TESTER`, same security values; `seed:user:approver`: `approver`, `검토자`, `APPROVER`, same security values. | URS-E-001. Names, IDs, and password are URS 근거 없음, 기본값 except harness-mandated `1234`. |
| `TRAINING` | One completed row per seeded user: `user_id`, the matching role, `training_title=RSMS CSV 실습 역할 및 기능 교육`, `completion_date=2026-08-25`, `status=completed`, `evidence_ref=교육용 시드`. | URS-L-002. Content is URS 근거 없음, 기본값. |

### 8.2 Master data

| Tab | Deterministic rows | Source |
| --- | --- | --- |
| `MANUFACTURERS` | `seed:mfr:merck`, `Merck`, active; `seed:mfr:sigma`, `Sigma-Aldrich`, active. | URS-D-002. Values are URS 근거 없음, 기본값. |
| `LOCATIONS` | `seed:loc:qa-a-01-01`: `품질관리실`, `A`, `01`, `01`, active; `seed:loc:qa-a-01-02`: `품질관리실`, `A`, `01`, `02`, active; `seed:loc:qa-b-02-01`: `품질관리실`, `B`, `02`, `01`, active. | URS-D-002. Hierarchy values are URS 근거 없음, 기본값. |
| `ITEMS` | `seed:item:rgt-acn`: `RGT-0001`, `시약`, `일반시약`, `Acetonitrile HPLC grade`, `mL`, `실온(15~25℃)`, active; `seed:item:std-paracetamol`: `STD-0001`, `표준품`, `RS`, `Paracetamol Reference Standard`, `mg`, `냉장(2~8℃)`, active; `seed:item:rgt-nacl`: `RGT-0002`, `시약`, `일반시약`, `Sodium Chloride`, `g`, `실온(15~25℃)`, active. | URS-D-002. Values are URS 근거 없음, 기본값. |

### 8.3 Lot and transaction data

| Tab | Deterministic row data | Expected status and evidence | Source |
| --- | --- | --- | --- |
| `LOTS` or receipt table | `seed:lot:rgt-acn`, `management_number=RGT-20260815-0001`, item `RGT-0001`, manufacturer `Merck`, `lot_no=ACN-2608-01`, receipt date `2026-08-15`, manufacturer expiry `2026-09-15`, received/current quantity `500 mL`, first location, approval `승인완료(Approved)`, inventory `미개봉(Unopened)`. | Provides a valid approved Lot and a manufacturer-expiry-imminent example as of the seed date. | URS-D-002, URS-D-003, URS-D-004. Values are URS 근거 없음, 기본값. |
| `LOTS` or receipt table | `seed:lot:std-paracetamol`, `management_number=STD-20260805-0001`, item `STD-0001`, manufacturer `Sigma-Aldrich`, `lot_no=PRS-2608-01`, receipt date `2026-08-05`, manufacturer expiry and actual usable expiry `2026-08-24`, received/current quantity `100 mg`, second location, approval `승인완료(Approved)`, inventory `만료(Expired)`. | Provides the required expired-record retention path. It is not selectable for use or official label print. | URS-D-002, URS-D-004, URS-D-005. Values are URS 근거 없음, 기본값. |
| `LOTS` or receipt table | `seed:lot:rgt-nacl`, `management_number=RGT-20260810-0001`, item `RGT-0002`, manufacturer `Merck`, `lot_no=NACL-2608-01`, receipt date `2026-08-10`, manufacturer expiry `2027-08-10`, opened date `2026-08-20`, opened-use expiry `2026-09-19`, received quantity `1000 g`, current quantity `750 g`, third location, approval `승인완료(Approved)`, inventory `개봉(Opened)`. | Provides an open, usable Lot and stock-before/after traceability. | URS-D-002, URS-D-003, URS-D-004. Values are URS 근거 없음, 기본값. |
| `USAGE` | `seed:usage:nacl-001`, linked to `RGT-20260810-0001`, use quantity `250 g`, usage content `교육용 사용기록`, actor `tester`, server KST use timestamp, stock before `1000`, stock after `750`. | Confirms transaction-to-Lot linkage and quantity storage. | URS-D-003, URS-D-004. Values are URS 근거 없음, 기본값. |
| `APPROVALS`, `E_SIGNATURES`, and `AUDIT` | One persisted approval/signature history for each seeded Lot, signed by `approver`, plus matching `DATA_*` audit rows. Seed audit values must omit the initial password. | Confirms durable approval and audit records. | URS-D-002, URS-F-142. Values are URS 근거 없음, 기본값. |

The seed routine first ensures tabs, then looks up each deterministic seed key or management number. Missing records are added with all required related records; existing matching records are neither duplicated nor overwritten. A later seed call returns the same logical dataset and does not add a second receipt, use record, approval, signature, or baseline audit event. [URS-I-003, URS-D-002]

## 9. Evidence and acceptance checks

| Evidence ID | Exercise and expected result | Requirement |
| --- | --- | --- |
| `AT-SEC-01` | Perform successful login, failed login, fifth failed login, ADMIN unlock, password reset/change, account creation/status/role change, manual logout, and denied-role route. Verify immutable SECURITY rows, redacted password values, actor snapshots, and KST seconds. | URS-F-141, URS-F-145, URS-F-149, URS-D-001 |
| `AT-DATA-01` | Create/update/inactivate master data; create and submit receipt; approve and reject through electronic signature; open, use, invalidate, request/approve/reject adjustment and disposal. Verify every required DATA code, before/after, reason, target management number, and retained history. | URS-F-142, URS-F-143, URS-D-004 |
| `AT-IMM-01` | Attempt direct audit update/delete as `ADMIN` and another role. Server denies the route, UI has no control, existing audit row remains unchanged, and the denial is logged. | URS-F-145, URS-F-149 |
| `AT-AUD-01` | Query audit with actor, period, action type, and management number together; verify all roles can read and only `ADMIN`/`APPROVER` can print the filtered report. | URS-F-146 |
| `AT-EXP-01` | Export inventory, usage history, and ledger data. Verify one successful `DATA_EXPORT` entry per download with KST timestamp, user ID, data kind, and exact canonical filters; verify Excel metadata contains the same traceability values. | URS-F-147, URS-F-148 |
| `DI-PERSIST-01` | Save each record class, refresh, log out/in, and restart the app. Verify identical persisted values, signatures, audit rows, and management-number linkage. Test inactive, exhausted, expired, and disposed records remain queryable. | URS-D-002, URS-D-004, URS-D-005 |
| `DI-QTY-01` | Test `EA` fractional rejection, three-decimal acceptance for another UOM, fourth-decimal rejection/rounding path, and non-negative stock enforcement. | URS-D-003, URS-N-001 |
| `IF-FAIL-01` | Simulate a Sheets/API error. Verify a clear Korean error, no success banner, no false local persistence, and retry is available. | URS-I-001, URS-I-002, URS-T-003 |
| `IF-IDEMP-01` | Submit a receipt, use, adjustment, and disposal request, then repeat each with the same idempotency key after a simulated uncertain response. Verify one business record and one corresponding business audit event only. | URS-I-003 |
| `ENV-01` | In current Chrome on an internet-connected classroom PC, seed Sheets, login, list inventory, open Lot detail, verify KST display and textual status labels, and measure the three N-002 actions at or below five seconds. | URS-T-001, URS-T-002, URS-T-004, URS-N-002, URS-N-003, URS-E-001 |

Google Sheets connectivity, browser performance, and actual service sharing are environment verification items. If environment values are unavailable, code and route evidence can be complete while these checks remain `environment_pending`; they must not be described as executed. [URS-C-001]

## 10. Documentation, lifecycle, gaps, and integration requests

### 10.1 Required delivery updates

| Deliverable | Required content | Requirement |
| --- | --- | --- |
| `README.md` | Chrome/current-browser and internet prerequisites, Google Sheets and Apps Script dependency, no-local-storage rule, seed procedure, individual-account operation, education-only notice, and statement that managed-service availability/backup is outside app control. | URS-T-001 to URS-T-003, URS-E-001, URS-C-001, URS-C-002 |
| `IMPLEMENTED.md` | Clause-to-route/UI/evidence traceability for every assigned functional and supplemental clause, distinguishing code evidence from environment-pending evidence. | URS-L-001, URS-L-003 |
| `CHANGELOG.md` | Change description, affected clause IDs, implementation impact, test impact, and version/date. | URS-L-001, URS-L-003 |
| Change-control record | For each change, retain requested change, impact assessment, approval decision, regression scope, and evidence reference. | URS-L-001 |
| Training record | Maintain a durable role/function education record for every user before their use of the system. | URS-L-002 |
| Version record | Maintain source version and deployment/version identifier with a date and changelog reference; do not claim a deployment that did not occur. | URS-L-003 |

### 10.2 Gaps and defaults requiring orchestrator decisions

1. `URS-F-144` contains the typographical text `감0사추적`; this specification interprets it as `감사추적`. The field rule is required by the assigned event clauses, but ownership should remain with the clause's assigned analyzer.
2. The URS does not define an audit event-code vocabulary, JSON representation, reason policy for every administrative change, idempotency-key protocol, retention duration, RPO/RTO, or an application-managed backup process. The defaults in this specification are marked `URS 근거 없음, 기본값` where applicable. [URS-C-001]
3. The harness mandates initial password `1234`, while the functional URS password-complexity rule requires 12 characters. Treat `1234` only as a training temporary-password exception, force `must_change_password`, and record the exception and rationale in `DECISIONS.md` before release.
4. Sheets' read-check-write mechanism has no atomic transaction or uniqueness constraint. The `IDEMPOTENCY` tab and natural-identity reconciliation reduce duplicate retries but do not create a managed database guarantee. Document and test this educational constraint. [URS-I-003, URS-C-001]
5. The following shared changes are required from the orchestrator before builders can implement this contract: define all table headers including `AUDIT`, `IDEMPOTENCY`, and `TRAINING`; expose a shared server-only audit helper with redaction; expose a shared KST formatter/time factory; and make an idempotency helper available to all state-changing route owners. No analyzer changes shared files.

