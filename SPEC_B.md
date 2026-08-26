# SPEC B: Core inventory records and workflow

## 1. Scope and implementation contract

This specification is the implementation authority for core laboratory reagent and standard material inventory workflows. It implements the Intended Use as a controlled flow: master item selection, receipt draft and approval, opening, use, inventory state calculation, adjustment, disposal, review, electronic signature, query, ledger, label, dashboard, alarm, warehouse monitoring, and print. [URS §2.2, §6.2]

Covered functional clause IDs: URS-F-002 to URS-F-009, URS-F-013, URS-F-015, URS-F-019 to URS-F-022, URS-F-026 to URS-F-050, URS-F-052 to URS-F-118, URS-F-124, URS-F-134 to URS-F-139, URS-F-144, and URS-F-150 to URS-F-163.

All mutation APIs must authenticate from the httpOnly server session, authorise the role server-side, validate the complete state from Google Sheets, calculate server-side, append audit data, and only then persist. Client validation only improves usability. Client calls use /api routes with cache: no-store. Data pages and route handlers use force-dynamic, revalidate 0, and nodejs. All persisted timestamps are ISO values and all displayed system timestamps use KST format YYYY-MM-DD HH:MM:SS. [URS-F-134, URS-F-136, URS-F-139, URS-F-144, URS-D-001, URS-I-001, URS-T-002 to URS-T-004]

No workflow record is physically deleted. No client storage is a business-data source. An unsuccessful Sheets write must return an understandable failure message and must not display success. Every mutation receives a client-generated request_id which is stored with the resulting transaction; a repeated request_id returns the existing result rather than creating another receipt, use, adjustment, or disposal record. [URS-F-135, URS-I-002, URS-I-003, URS-T-003]

## 2. Screens and access

Follow the required screen sequence: dashboard, master data, registration, record list and detail, review and approval, output, alarm, audit trail, password change, and administrator settings. A table is a full-width single card with fixed columns, overflow protection, a detail modal, manual refresh, and no polling. Status always has its Korean text label as well as a visual badge. [URS §6.2, URS-F-076, URS-N-003, design.md §5.4 and §6.3]

| Korean screen | Proposed route | Access and server guard | Contents and clause IDs |
| --- | --- | --- | --- |
| 메인 | / | ADMIN, TESTER, APPROVER | KPI counts and linked inventory result list: 승인대기, 미개봉, 개봉, 유효기간 임박, 만료, 소진, 폐기. [URS-F-073 to URS-F-076] |
| 기준정보 | /master-data | ADMIN write; TESTER and APPROVER read only | Item type, detail, code, UOM, storage condition, MSDS, maximum opened quantity, and minimum stock. Manufacturer and location references are read here. [URS-F-002 to URS-F-015, URS-F-050, URS-F-088] |
| 입고등록 | /receipts | TESTER only for create, own draft edit, own rejected resubmission | Item-derived values, receipt data, draft list, submit for approval. [URS-F-019 to URS-F-033, URS-F-137] |
| 승인관리 | /approvals | APPROVER decides; ADMIN read only; TESTER sees own request only | Pending receipt, adjustment, and disposal queues; complete detail; electronic approval and rejection. [URS-F-034 to URS-F-047, URS-F-089 to URS-F-103] |
| 재고조회 | /inventory | ADMIN, TESTER, APPROVER | Multiple-filter lot list, manual reset and refresh, barcode input, state-link query. [URS-F-104 to URS-F-109, URS-F-117] |
| Lot 상세 | /inventory/[management_no] | ADMIN, TESTER, APPROVER | Receipt, approval and rejection, opening, current stock, actual usable date, current state, use, adjustment, disposal, and location-move history ordered by occurrence time. [URS-F-108, URS-F-109, URS-F-138, URS-F-159] |
| 사용등록 | /usage | TESTER only | Eligible Lot select or barcode lookup, open action, use action, immutable use list, own invalidation action. [URS-F-048 to URS-F-072] |
| 재고조정/폐기 | /inventory-actions | TESTER requests; APPROVER review via approval queue; ADMIN and APPROVER read only | Adjustment and disposal request forms and request results. [URS-F-089 to URS-F-103] |
| 관리대장 | /ledgers | ADMIN, TESTER, APPROVER | Separate reagent and standard ledger views, print, and Excel export of current query and use history. [URS-F-110 to URS-F-113, URS-F-118] |
| 라벨 출력 | /labels | All can preview eligible labels; TESTER only can print | Official-label eligibility list, barcode, preview, and print. The same eligibility rule is rechecked for preview and print. [URS-F-114 to URS-F-117] |
| 알람 | /alarms | ADMIN, TESTER, APPROVER | Manufacturer expiry soon, opened-use expiry soon, expired, and low-stock lists, separately identified where more than one alert applies. [URS-F-077 to URS-F-088] |
| 창고 모니터링 | /warehouse | ADMIN, TESTER, APPROVER | Warehouse/Rack/Column/Level visual tree, location selection, Lot placement, item/Lot/management-number location search, and TESTER move dialog. [URS-F-150, URS-F-151, URS-F-152, URS-F-153, URS-F-154, URS-F-155, URS-F-156 to URS-F-163] |
| 감사추적 | /audit | All can query if permitted by the RBAC matrix; report print remains ADMIN and APPROVER only | Audit detail must include actor, action, target, occurrence time, before and after values, and reason where required. [URS-F-144] |
| 비밀번호 변경 | /password | Logged-in user | Password input is masked. [URS-F-134] |
| 관리자 설정 | /admin | ADMIN only | Account status can change without breaking historic actor or signature references. [URS-F-124] |

Any unauthorised page or action request returns 403, shows the exact URS guidance, and routes the client to 메인: “권한이 없는 화면 또는 기능에 접근을 시도하면 접근이 차단되고 안내 메시지가 표시된 후 메인 화면으로 이동한다.” [URS §6.3]

### API surface

| API | Server-only responsibility |
| --- | --- |
| GET/POST /api/items and PATCH /api/items/[item_id] | Item fields, sequential immutable item code, MSDS references, max opened quantity, and minimum stock. |
| GET/POST /api/receipts and PATCH /api/receipts/[management_no] | Draft create and own-draft/rejected edit, management-number generation, master-data snapshot, field validation. |
| POST /api/receipts/[management_no]/submit | Final validation, request history append, Pending Approval transition. |
| GET /api/approvals and POST /api/approvals/[request_id]/decision | Pending queues and atomic APPROVER password recheck, decision, electronic signature, receipt stock initialisation, adjustment or disposal result. |
| GET /api/lots and GET /api/lots/[management_no] | Filtered list, detail, history, current calculated state, barcode lookup. |
| POST /api/lots/[management_no]/open | TESTER eligibility, configured opened-total limit, opening timestamp and actual-date calculation. |
| POST /api/lots/[management_no]/uses and POST /api/uses/[use_id]/invalidate | One-time stock debit and immutable use or own-record invalidation. |
| POST /api/lots/[management_no]/adjustments and POST /api/lots/[management_no]/disposals | TESTER request creation and Lot operation lock. |
| GET /api/dashboard and GET /api/alarms | KST recalculation and current aggregate/list outputs. |
| GET /api/ledgers/[management_no], GET /api/export/inventory, GET /api/export/uses | Ledger build, Excel-compatible export metadata, and export audit. |
| GET /api/labels/[management_no] and POST /api/labels/[management_no]/print | Eligibility recheck, barcode value, preview/print payload, and print audit. |
| GET /api/warehouse, GET /api/warehouse/search, POST /api/lots/[management_no]/location-moves | Hierarchy, lookup, one-current-location validation, and move history. |

Every listed POST or PATCH endpoint must invoke the shared append-only audit service. The orchestrator must allocate the shared audit helper and Sheets schemas before builders implement these routes. [URS-F-144]

## 3. Business entities and field schemas

### 3.1 Common persistence conventions

Use auto for system values. Dates are YYYY-MM-DD KST calendar dates. Timestamp fields are ISO timestamp storage and render as KST YYYY-MM-DD HH:MM:SS. Quantity values are persisted as decimal-safe strings or scaled integers, never binary floating-point values. All user references retain immutable user_id and user_name snapshots to keep historic records and signatures after account deactivation. [URS-F-124, URS-F-136, URS-F-139]

### 3.2 item_master

| key and Korean label | Required | Type, value, and default | Source |
| --- | --- | --- | --- |
| item_id, 품목 ID | auto | immutable unique string | URS 근거 없음, 기본값 |
| item_code, 품목코드 | auto | immutable unique RGT-0001 or STD-0001 pattern, sequential by item_type | URS-F-006, URS-F-007 |
| item_type, 품목유형 | yes | enum 시약 or 표준품 | URS-F-002 |
| detail_category, 상세구분 | yes | 시약: 표준시약 or 일반시약. 표준품: RS, IRS, WS, or HPRS. Clear invalid prior selection when item_type changes. | URS-F-003, URS-F-004 |
| item_name, 품목명 | yes | trimmed non-empty text | URS-F-005 |
| base_uom, 기본 UOM | yes | mg, g, kg, μL, mL, L, or EA | URS-F-008 |
| storage_condition, 보관조건 | yes | 실온(15~25℃), 냉장(2~8℃), 냉동(-20℃ 이하), or 기타 | URS-F-009 |
| storage_condition_detail, 보관조건 상세내용 | conditionally yes | non-empty text only when storage_condition is 기타; otherwise null | URS-F-009 |
| maximum_opened_quantity, 동일 품목 총 개봉 수량 한도 | no | decimal in base_uom, null means no configured limit | URS-F-050; URS 근거 없음, 기본값 for null semantics |
| minimum_stock_quantity, 최소 재고수량 | no | non-negative decimal in base_uom, null means no low-stock threshold | URS-F-088; URS 근거 없음, 기본값 for null semantics |
| active_status, 활성 상태 | auto/default active | ACTIVE or INACTIVE. Existing Lot snapshots must retain prior display values. | URS-F-013 |
| created_by, created_at, updated_by, updated_at | auto | immutable creation fields; current update actor/time are auto | URS-F-136 |

item_code generation is per item_type sequence. On a create transaction, find the greatest existing numeric suffix for the selected type, allocate the next four-digit suffix, and persist only if no code collision exists. If the four-digit range is exhausted, reject rather than creating a nonconforming code. The overflow message is URS 근거 없음, 기본값: “품목코드 4자리 순번을 더 이상 부여할 수 없습니다.” [URS-F-006, URS-F-007]

### 3.3 Reference entities

| entity | fields | Required behaviour |
| --- | --- | --- |
| manufacturer_master, 제조사 | manufacturer_id auto, manufacturer_name, active_status, creation/update auto fields | Receipt uses a snapshot of the selected manufacturer. An inactive manufacturer cannot be selected for a new receipt; past receipt values remain. [URS-F-013] |
| storage_location, 보관위치 | location_id auto, warehouse, rack, column, level, display_path auto, active_status, creation/update auto fields | display_path is warehouse / rack / column / level. Each four-part path is unique. A location must be ACTIVE for receipt or move selection; historic records retain its snapshot. [URS-F-013, URS-F-150, URS-F-160] |
| msds_document, MSDS 자료 | msds_id auto, item_id, document_name, reference_url, registered_by auto, registered_at auto, active_status | Multiple MSDS references per item may be shown and opened. Store a reference URL, not a secret or browser-local blob. Binary storage location is not specified. [URS-F-015; URS 근거 없음, 기본값 for URL reference] |

### 3.4 lot_receipt and lot projection

lot_receipt is the immutable receipt record plus permitted draft/rejected edits. lot_current is a server-maintained current projection keyed by management_no. Do not allow clients to submit auto, status, or calculated fields.

| key and Korean label | Required | Type, value, and default | Source |
| --- | --- | --- | --- |
| management_no, 관리번호 | auto | immutable unique RGT-YYYYMMDD-0001 for 시약 or STD-YYYYMMDD-0001 for 표준품, based on receipt_date | URS-F-019 to URS-F-021 |
| receipt_id, 입고 기록 ID | auto | immutable unique internal ID | URS 근거 없음, 기본값 |
| item_id and item_code | yes and auto snapshot | selected registered item and immutable code snapshot | URS-F-019 to URS-F-022 |
| item_type, detail_category, item_name | auto snapshot | derived from the selected item; never editable in the receipt | URS-F-022 with upstream item rules |
| manufacturer_id, manufacturer_name | yes | active reference and snapshot | URS-F-013, URS-F-022 |
| lot_no, Lot No. | yes | trimmed non-empty text | URS-F-022 |
| receipt_date, 입고일 | yes | KST date, must not be after current KST date | URS-F-022, URS-F-028 |
| manufacturer_expiry_date, 제조사 유효기간 | yes | KST date, not before receipt_date | URS-F-022, URS-F-029 |
| receipt_quantity, 입고수량 | yes | positive quantity in base_uom with quantity rules below | URS-F-022, URS-F-026, URS-F-027 |
| uom, UOM | auto snapshot | item base_uom, immutable | URS-F-022 |
| location_id and location_path | yes | active storage_location reference and path snapshot | URS-F-013, URS-F-022 |
| storage_condition and storage_condition_detail | auto snapshot | item fields, immutable at receipt | URS-F-022 |
| post_open_use_period_days, 개봉 후 사용기간 | yes | integer Day, at least 1 | URS-F-022, URS-F-030 |
| receipt_status, 입고 기록 상태 | auto | DRAFT, PENDING_APPROVAL, APPROVED, or REJECTED. Initial DRAFT. | URS-F-031 to URS-F-045 |
| approval_requested_by, approval_requested_at | auto on submit | user ID/name snapshot and timestamp | URS-F-033 |
| created_by, created_at, updated_by, updated_at | auto | actor and KST timestamp, never client-editable | URS-F-136 |
| current_quantity, 현재 재고수량 | auto on approval | receipt_quantity at approval, then server-only mutations | URS-F-041, URS-F-064 to URS-F-067 |
| inventory_status, 재고상태 | auto | UNOPENED, OPENED, EXHAUSTED, EXPIRED, or DISPOSED, calculated by the priority rule | URS-F-041, URS-F-054, URS-F-068, URS-F-083 to URS-F-087, URS-F-103 |
| opened_at, opened_by, opened_by_name | auto on opening | timestamp and current TESTER snapshot | URS-F-052 to URS-F-055 |
| post_open_expiry_date, 개봉 후 사용기한 | auto | opened_date plus post_open_use_period_days | URS-F-052 |
| actual_usable_expiry_date, 실제 사용가능기한 | auto | manufacturer expiry while unopened, otherwise the earlier of manufacturer and post-open expiry | URS-F-053, URS-F-078, URS-F-079 |
| current_location_id and current_location_path | auto from receipt or move | exactly one current active or historic location reference | URS-F-150 to URS-F-163 |
| pending_adjustment_id, pending_disposal_id | auto | nullable request references used as operation locks | URS-F-092, URS-F-094, URS-F-100 |

Management-number generation is an atomic create operation. For the selected item type and receipt_date, allocate the next unused four-digit suffix beginning at 0001, including prior records of every receipt state, then persist receipt and number in one transaction boundary. A repeated request_id must return its already allocated record. A draft can therefore keep its allocated management_no when resubmitted. [URS-F-019, URS-F-020, URS-F-021, URS-I-003]

### 3.5 Workflow records

| entity | Fields and required values | Source |
| --- | --- | --- |
| approval_request_history, 승인요청 및 처리 이력 | request_id auto; request_type RECEIPT, ADJUSTMENT, or DISPOSAL; target_management_no; cycle_no auto; requested_by and requested_at auto; decision PENDING, APPROVED, or REJECTED; decision_reason required for rejection; decision_by and decision_at auto; signature_id; immutable prior cycles. | URS-F-033 to URS-F-047, URS-F-092 to URS-F-103, URS-F-137 |
| electronic_signature, 전자서명 | signature_id auto; target_type; target_id; signer_user_id; signer_name; signed_at; meaning Approved or Rejected; password_verified_at auto; request_id. Never retain submitted password. The record is permanent and linked to the target. | URS-F-037 to URS-F-047, URS-F-095, URS-F-101, URS-F-134 |
| opening_record, 개봉기록 | opening_id auto; management_no; opened_at auto; opened_by auto; prior_status; resulting_status OPENED; resulting_post_open_expiry_date auto; resulting_actual_usable_expiry_date auto. One row per Lot only. | URS-F-048 to URS-F-055 |
| usage_record, 사용기록 | use_id auto; management_no; quantity; uom auto from Lot; use_description, 사용내용; used_by and used_at auto; pre_quantity auto; post_quantity auto; status VALID or INVALID; invalid_reason conditionally required; invalidated_by and invalidated_at auto; original_use_id equals use_id. | URS-F-056, URS-F-057, URS-F-058 to URS-F-072, URS-F-138 |
| inventory_adjustment_request, 재고조정 요청 | adjustment_id auto; management_no; pre_quantity auto; adjusted_quantity; uom auto from Lot; adjustment_reason; status PENDING, APPROVED, or REJECTED; requested_by/at auto; rejection_reason conditionally required; approved_by/at auto; signature_id; post_quantity auto only on approval. | URS-F-089 to URS-F-098 |
| disposal_request, 폐기 요청 | disposal_id auto; management_no; pre_quantity auto; disposal_reason; pre_inventory_status auto; status PENDING, APPROVED, or REJECTED; requested_by/at auto; rejection_reason conditionally required; approved_by/at auto; signature_id. Disposal approval retains quantity and changes status. | URS-F-099 to URS-F-103 |
| location_move, 보관위치 이동이력 | move_id auto; management_no; from_location_id and path snapshot; to_location_id and path snapshot; move_reason; moved_by and moved_at auto. No update or delete route. | URS-F-156, URS-F-157 to URS-F-163 |
| audit_event, 감사추적 | audit_id auto; actor_user_id/name; action; target_type; target_identifier; occurred_at; before_value; after_value; reason; request_id. Append only. | URS-F-144 |

### 3.6 Read models, output, and alarms

| entity | Fields and behaviour | Source |
| --- | --- | --- |
| inventory_query | Filters: item_type, detail_category, item_name, manufacturer, lot_no, management_no, receipt_status, inventory_status, location, manufacturer expiry range, actual usable expiry range. All supplied filters combine with AND. | URS-F-104, URS-F-105, URS-F-106, URS-F-107 |
| ledger_row | Header fields: item_name, manufacturer_name, lot_no, manufacturer_expiry_date, location_path, storage_condition. Daily transaction rows: transaction_date, receipt_quantity, use_quantity, current_quantity, use_description, user. Use date order. | URS-F-110 to URS-F-113 |
| label_payload | management_no, item_type, item_name, manufacturer_name, lot_no, current_quantity, uom, location_path, storage_condition, manufacturer_expiry_date, barcode_value. Also opened_date and actual_usable_expiry_date for OPENED. | URS-F-114, URS-F-115, URS-F-116, URS-F-117 |
| export_metadata | exported_at KST, exporter_user_id, exporter_name, export_kind, applied_query_conditions serialized. Place it in a visible metadata sheet or first rows before table headers. | URS-F-113, URS-F-118 |
| alarm_result | management_no, item and Lot identity, alert_type, expiry_date, remaining_days, current_quantity, uom, inventory_status, calculated_at. A single Lot may emit both manufacturer-expiry and post-open-expiry rows. | URS-F-080 to URS-F-088 |

## 4. State machines

### 4.1 Receipt approval state

| Code | Korean display value | Meaning |
| --- | --- | --- |
| DRAFT | 임시저장(Draft) | First saved receipt. |
| PENDING_APPROVAL | 승인대기(Pending Approval) | Complete record submitted for review. |
| APPROVED | 승인완료(Approved) | APPROVER signature accepted; Lot stock projection exists. |
| REJECTED | 반려(Rejected) | APPROVER signature rejected; TESTER can view reason and edit own record. |

| From -> To | Role | Server condition and result |
| --- | --- | --- |
| none -> DRAFT | TESTER | Create own receipt. Allocate management_no. Initial status must be DRAFT. |
| DRAFT -> DRAFT | creating TESTER | Only own record may edit. Revalidate the entire draft. [URS-F-032] |
| DRAFT -> PENDING_APPROVAL | TESTER | Only own record; every required value and format passes; append request history and requester/time. |
| REJECTED -> DRAFT | TESTER | Only own rejected record edits. Preserve all old request/rejection rows. |
| REJECTED -> PENDING_APPROVAL | TESTER | Modified own record passes final validation; append a new request cycle. |
| PENDING_APPROVAL -> APPROVED | APPROVER | Password recheck succeeds; required record and requester/time shown; signature meaning Approved. Initialise current_quantity to receipt_quantity and status UNOPENED. [URS-F-036, URS-F-040, URS-F-041] |
| PENDING_APPROVAL -> REJECTED | APPROVER | Non-empty rejection reason and password recheck succeed; signature meaning Rejected; preserve record and history; state becomes REJECTED and reason is visible to TESTER. [URS-F-042 to URS-F-044] |

No direct update, deletion, or state transition is allowed for APPROVED. PENDING_APPROVAL cannot be edited or deleted by TESTER. Any unlisted transition is rejected server-side. [URS-F-031 to URS-F-047, URS-F-135, URS-F-137]

### 4.2 Inventory status state

| Code | Korean display value | Derivation |
| --- | --- | --- |
| UNOPENED | 미개봉(Unopened) | Approved, positive current quantity, no opening history, not expired or disposed. |
| OPENED | 개봉(Opened) | Approved, positive current quantity, opening history exists, not expired or disposed. |
| EXHAUSTED | 소진(Exhausted) | Approved, current quantity equals zero, not expired or disposed. |
| EXPIRED | 만료(Expired) | KST current time is from 00:00:00 of the calendar day after actual usable expiry, unless disposed. |
| DISPOSED | 폐기(Disposed) | Disposal approval completed. |

The single status is calculated in this exact priority: DISPOSED > EXPIRED > EXHAUSTED > OPENED > UNOPENED. An upper condition can never auto-demote to a lower status. Expired and disposed history stays queryable. [URS-F-083, URS-F-084, URS-F-085, URS-F-086, URS-F-087]

| Trigger | Allowed resulting state |
| --- | --- |
| Receipt approval | UNOPENED with current_quantity = receipt_quantity. |
| TESTER opening | OPENED if not overridden by an upper status. [URS-F-049, URS-F-054] |
| Valid use leaves positive amount | OPENED if not overridden by an upper status. |
| Valid use or approved adjustment produces zero | EXHAUSTED unless EXPIRED or DISPOSED. |
| Approved adjustment raises EXHAUSTED quantity above zero | OPENED if opening history exists; otherwise UNOPENED; never restore if EXPIRED or DISPOSED. |
| KST expiry recalculation | EXPIRED from the day after actual usable expiry. |
| Disposal approval | DISPOSED. Disposal rejection restores the pre-request inventory_status exactly. |

### 4.3 Use, adjustment, disposal, and location states

| Object | Codes and allowed transitions |
| --- | --- |
| usage_record | VALID -> INVALID only by the original TESTER with a required invalid reason. INVALID never changes current_quantity. No update or delete transition exists. [URS-F-069 to URS-F-072] |
| inventory_adjustment_request | PENDING -> APPROVED or REJECTED by APPROVER after password recheck. PENDING locks opening, use, another adjustment, and disposal. APPROVED records pre/post quantity, reason, requester, approver, and approval timestamp and sets Lot current_quantity once; REJECTED leaves current_quantity unchanged and exposes reason. [URS-F-089 to URS-F-096, URS-F-097, URS-F-098] |
| disposal_request | PENDING -> APPROVED or REJECTED by APPROVER after password recheck. PENDING locks opening, use, adjustment, and another disposal. APPROVED sets DISPOSED; REJECTED restores the exact pre-request inventory_status. [URS-F-099 to URS-F-103] |
| location_move | A move is an immutable event, not an editable state. TESTER may add one only when receipt status is APPROVED and inventory status is not DISPOSED. Replace current_location only after validating ACTIVE target location and one-current-location constraint. [URS-F-156 to URS-F-163] |

The adjustment and disposal locks deliberately do not block a location move because the URS lock wording is limited to operations affecting stock quantity or inventory status, while the move requirement independently permits any approved, non-disposed Lot. [URS-F-094, URS-F-100, URS-F-156]

## 5. Calculation and judgement rules

### 5.1 Quantity rules

| Calculation or judgement | Exact rule |
| --- | --- |
| Receipt quantity | receipt_quantity > 0. For EA, it is an integer. For every other UOM, input scale is at most three decimal places. Reject excess precision rather than silently round input. [URS-F-026, URS-F-027] |
| Use quantity | use_quantity > 0 and use_quantity <= current_quantity measured in the Lot UOM. UOM is copied from the Lot and cannot be changed. Do not convert between UOMs. [URS-F-059 to URS-F-061] |
| Post-use inventory | pre_quantity - use_quantity -> post_quantity. Debit exactly once after duplicate request protection. post_quantity must equal the persisted current_quantity and must never be negative. [URS-F-064, URS-F-065, URS-F-067] |
| Adjustment quantity | adjusted_quantity >= 0, in the unchanged Lot UOM. Approval makes current_quantity equal adjusted_quantity, once. Pending or rejected requests never change it. [URS-F-090 to URS-F-098] |
| Persisted result precision | EA is an integer. Other UOM results are stored/displayed with scale <= 3. If a calculation creates more precision, round at the fourth decimal place using decimal half-up rounding. [URS-F-066, URS-F-067] |
| Maximum opened total | When item.maximum_opened_quantity is configured, aggregate current_quantity of all same-item Lots that have opening history, positive current quantity, and are not DISPOSED. Proposed default excludes EXPIRED Lots from the usable opening cap. Candidate opening is allowed only if aggregate <= configured maximum after including the candidate Lot. [URS-F-050; URS 근거 없음, 기본값 for aggregate definition] |
| Minimum stock | When item.minimum_stock_quantity is configured, aggregate current_quantity of approved, not DISPOSED, not EXPIRED Lots for the item. Emit low-stock when aggregate <= minimum_stock_quantity. [URS-F-088; URS 근거 없음, 기본값 for usable-stock aggregation] |

### 5.2 Date, expiry, and alarms

| Calculation or judgement | Exact rule |
| --- | --- |
| Opening date | opened_date = KST date component of server opened_at. |
| Post-open expiry | post_open_expiry_date = opened_date + post_open_use_period_days calendar days. [URS-F-052] |
| Actual usable expiry, unopened | actual_usable_expiry_date = manufacturer_expiry_date. [URS-F-078] |
| Actual usable expiry, opened | actual_usable_expiry_date = earlier(manufacturer_expiry_date, post_open_expiry_date). [URS-F-053, URS-F-079] |
| Valid date | A Lot remains valid through its actual usable expiry calendar date. It becomes EXPIRED from the next day 00:00:00 KST. [URS-F-077, URS-F-083] |
| Manufacturer expiry alert | manufacturer_expiry_date is after KST current date and remaining_days is less than or equal to 30. Therefore 1 <= remaining_days <= 30. [URS-F-080] |
| Post-open expiry alert | post_open_expiry_date is after KST current date and remaining_days is less than or equal to 7. Therefore 1 <= remaining_days <= 7. [URS-F-081] |
| Dual alert | Emit two distinct alert rows with their own alert_type and expiry_date when both rules match. [URS-F-082] |

Alarm eligibility defaults to approved Lots with positive usable stock and UNOPENED or OPENED state. This prevents draft, rejected, exhausted, expired, and disposed records from becoming actionable inventory alarms; the URS does not explicitly state this filter. [URS 근거 없음, 기본값]

### 5.3 Dashboard aggregation

At every dashboard request and after every successful receipt approval, opening, valid use, approved adjustment, disposal decision, and location-affecting state mutation, recalculate current state from persisted records and the KST current date. Count each Lot once per base inventory state and separately calculate expiry-soon and low-stock overlays. The dashboard must not use a cached client count. KPI selection maps to /inventory with the corresponding query filter; expiry-soon maps to /alarms?alert_type=MANUFACTURER_EXPIRY_SOON. [URS-F-073, URS-F-074, URS-F-075, URS-F-080 to URS-F-088]

## 6. Server-side blocking rules and exact messages

The following are ordered by precedence. Return the first applicable highest-priority rule in a structured error response. The UI renders its message in an error Banner. Any complete server recheck uses current persisted data, never client-supplied status.

### P1. Session and role

| Server check | Message |
| --- | --- |
| The session is missing, role lacks the route/action permission, or a TESTER attempts another TESTER's draft, rejected record, or use invalidation. | “권한이 없는 화면 또는 기능에 접근을 시도하면 접근이 차단되고 안내 메시지가 표시된 후 메인 화면으로 이동한다.” [URS §6.3] |
| Login or electronic-signature input attempts to expose stored password or passes a password field for storage or logging. | “로그인 및 전자서명 화면의 비밀번호는 평문으로 표시되지 않아야 하며 ADMIN을 포함한 다른 사용자가 저장된 비밀번호를 읽을 수 있는 형태로 조회할 수 없어야 한다.” [URS-F-134] |

### P2. Immutability and record status

| Server check | Message |
| --- | --- |
| Any physical deletion attempt for receipt, approval, rejection, opening, use, adjustment, disposal, move, or audit record. | “저장된 입고, 승인, 반려, 개봉, 사용, 재고조정 및 폐기 기록은 사용자가 물리적으로 삭제할 수 없어야 한다.” [URS-F-135] |
| Client attempts auto user IDs or generated timestamps in a mutation, or attempts to update them. | “시스템이 자동 기록하는 사용자 ID와 생성 및 처리 일시는 사용자가 임의로 수정할 수 없어야 한다.” [URS-F-136] |
| TESTER edits a PENDING_APPROVAL receipt. | “승인대기 상태의 기록은 TESTER가 수정하거나 삭제할 수 없어야 한다.” [URS-F-035] |
| Any user edits an APPROVED receipt, or resubmission would replace old cycles. | “승인 완료된 입고 기록은 직접 수정할 수 없어야 하며 반려 기록의 재요청 과정에서는 이전 요청 및 반려 이력이 유지되어야 한다.” [URS-F-137] |
| Client edits a completed use record instead of using own-record invalidation. | “저장 완료된 사용기록은 사용자가 직접 수정하거나 물리적으로 삭제할 수 없어야 한다.” [URS-F-069] |

### P3. Master, receipt, and submission validation

| Server check | Message |
| --- | --- |
| item_type absent or not 시약/표준품 | “품목유형은 '시약' 또는 '표준품' 중 하나를 필수로 선택해야 한다.” [URS-F-002] |
| Reagent detail is not 표준시약/일반시약, or standard detail is not RS/IRS/WS/HPRS | “품목유형이 '시약'인 경우 상세구분은 '표준시약' 또는 '일반시약' 중 하나를 선택해야 한다.” or “품목유형이 '표준품'인 경우 상세구분은 'RS', 'IRS', 'WS', 'HPRS' 중 하나를 선택해야 한다.” [URS-F-003, URS-F-004] |
| item_name absent, UOM invalid, or 기타 condition has no detail | “품목명은 필수 입력 항목이어야 한다.”, “기본 UOM은 'mg', 'g', 'kg', 'μL', 'mL', 'L', 'EA' 중 하나를 선택해야 한다.”, or “보관조건은 '실온(15~25℃)', '냉장(2~8℃)', '냉동(-20℃ 이하)', '기타' 중 하나를 선택할 수 있어야 하며, '기타' 선택 시 보관조건 상세내용을 입력해야 한다.” [URS-F-005, URS-F-008, URS-F-009] |
| A new receipt or move selects inactive item, manufacturer, or location. | “비활성화된 품목, 제조사 및 보관위치는 신규 입고 등록 시 선택할 수 없어야 하며 기존 기록에서는 원래 값이 유지되어야 한다.” [URS-F-013] |
| Management number or item code is client supplied, duplicate, or update is requested. | “관리번호는 시스템 내에서 중복될 수 없으며 생성 후 사용자가 수정할 수 없어야 한다.” or “품목코드는 시스템 내에서 중복될 수 없으며 사용자가 임의로 수정할 수 없어야 한다.” [URS-F-007, URS-F-021] |
| Receipt quantity fails positive, EA integer, or other-UOM precision validation. | “입고수량은 0보다 큰 값이어야 하며 UOM이 EA인 경우 정수만 입력할 수 있어야 한다.” or “UOM이 EA가 아닌 경우 입고수량은 소수점 이하 최대 3자리까지 입력할 수 있어야 한다.” [URS-F-026, URS-F-027] |
| receipt_date absent/future, manufacturer expiry absent/earlier than receipt date, or post-open period below one integer day. | “입고일은 필수 입력 항목이며 현재 날짜보다 미래 날짜를 입력할 수 없어야 한다.”, “제조사 유효기간은 필수 입력 항목이며 입고일보다 이전 날짜를 입력할 수 없어야 한다.”, or “개봉 후 사용기간은 일(Day) 단위의 1 이상 정수로 입력해야 한다.” [URS-F-028 to URS-F-030] |
| Submit has omitted required data or a failed format rule. | “필수 입력값과 형식 검증이 모두 통과된 경우에만 TESTER가 승인요청을 수행할 수 있으며, 승인요청 시 기록 상태는 '승인대기(Pending Approval)'로 변경되고 요청자와 요청일시가 자동 기록되어야 한다.” [URS-F-033] |

### P4. Approval and electronic signature

| Server check | Message |
| --- | --- |
| A receipt decision omits password, decision is not from current APPROVER, or password recheck fails. | “APPROVER가 승인 처리를 실행할 때 현재 로그인한 본인의 비밀번호를 다시 입력해야 한다.” and “전자서명 비밀번호가 현재 로그인한 APPROVER 계정의 비밀번호와 일치하지 않으면 승인 또는 반려 처리가 수행되지 않아야 한다.” [URS-F-037, URS-F-038] |
| Any rejection has no non-empty reason. | “APPROVER가 반려하는 경우 반려사유를 필수로 입력해야 한다.”, “APPROVER가 재고조정 요청을 반려하는 경우 반려사유를 필수로 입력하여야 하며, 해당 반려사유는 요청 기록과 함께 저장되어야 한다.”, or “APPROVER가 폐기 요청을 반려하는 경우 반려사유를 필수로 입력하여야 하며, 해당 반려사유는 요청 기록과 함께 저장되어야 한다.” [URS-F-042, URS-F-093, URS-F-102] |
| Adjustment or disposal decision omits current APPROVER password recheck. | “APPROVER는 재고조정 요청을 검토한 후 비밀번호 재입력 전자서명으로 승인 또는 반려할 수 있어야 한다.” or “APPROVER는 폐기 요청을 검토한 후 비밀번호 재입력 전자서명으로 승인 또는 반려할 수 있어야 한다.” [URS-F-095, URS-F-101] |

### P5. Opening and use

| Server check | Message |
| --- | --- |
| Opening target is not APPROVED, has non-positive stock, is expired/disposed, is not UNOPENED, already has opening history, has a pending quantity/state request, or would exceed configured opening maximum. | “승인완료 상태이며 현재 재고가 0보다 크고 만료 또는 폐기되지 않은 '미개봉(Unopened)' 상태의 Lot만 개봉 처리 대상으로 선택할 수 있어야 한다.”, “이미 개봉된 Lot에는 동일한 개봉 처리를 다시 수행할 수 없어야 한다.”, “재고조정 요청이 승인대기 상태인 Lot은 승인 또는 반려가 완료될 때까지 개봉, 사용등록, 추가 재고조정 요청 및 폐기요청 등 재고수량 또는 재고상태에 영향을 주는 업무를 수행할 수 없어야 한다.”, or “동일 품목의 총 개봉 수량을 관리자가 설정하여 통제가 가능해야한다.” [URS-F-048, URS-F-050, URS-F-055, URS-F-094, URS-F-100] |
| Use target is not APPROVED and OPENED with positive stock and non-expired actual usable date. | “TESTER는 승인완료 상태이고 재고상태가 '개봉(Opened)'이며, 현재 재고가 0보다 크고 실제 사용가능기한이 경과하지 않은 Lot에 대해서만 사용등록을 수행할 수 있어야 한다.” [URS-F-056] |
| Use attempts UNOPENED, expired, EXHAUSTED, or DISPOSED Lot. | “미개봉(Unopened) 상태의 Lot은 사용등록을 수행할 수 없으며 먼저 개봉 처리를 완료하여야 한다.”, “실제 사용가능기한이 경과한 Lot은 사용등록 대상으로 선택할 수 없어야 한다.”, or “재고상태가 '소진(Exhausted)' 또는 '폐기(Disposed)'인 Lot은 사용등록을 수행할 수 없어야 한다.” [URS-F-057, URS-F-062, URS-F-063] |
| Use quantity <= 0 or exceeds current quantity. | “사용수량은 0보다 큰 값만 입력할 수 있어야 한다.” or “사용수량이 현재 재고수량을 초과하는 경우 사용등록을 저장할 수 없어야 한다.” [URS-F-059, URS-F-061] |
| Client changes Lot UOM or attempts automatic conversion. | “사용등록 시 UOM은 해당 Lot의 입고 UOM을 자동 적용하고 사용자가 변경할 수 없어야 하며 시스템은 서로 다른 UOM 간 자동 환산을 수행하지 않아야 한다.” [URS-F-060] |
| Invalidation is not by original TESTER or has no reason. | “TESTER는 본인이 등록한 사용기록에 한하여 잘못 등록된 기록을 '무효(Invalid)' 상태로 처리할 수 있어야 한다.” and “무효 처리 시 무효사유를 필수로 입력하고 원 사용기록, 무효 처리자 및 무효 처리일시를 유지하여야 한다.” [URS-F-070, URS-F-071] |

### P6. Adjustment, disposal, output, and location

| Server check | Message |
| --- | --- |
| Adjustment or disposal target is not APPROVED or is DISPOSED. | “TESTER는 승인완료 상태이며 폐기되지 않은 Lot에 대해 재고조정 요청을 등록할 수 있어야 한다.” or “TESTER는 승인완료(Approved) 상태이며 폐기(Disposed) 상태가 아닌 Lot에 대해 폐기 요청을 등록할 수 있어야 한다.” [URS-F-089, URS-F-099] |
| Adjustment has missing reason, negative post quantity, or different UOM. | “재고조정 요청에는 현재 재고수량을 시스템이 자동 표시하고, 조정 후 수량과 조정사유를 필수로 입력해야 한다.” or “조정 후 수량은 0 이상이어야 하며 해당 Lot의 UOM과 동일한 단위로만 입력할 수 있어야 한다.” [URS-F-090, URS-F-091] |
| Adjustment or disposal request already pending and action affects stock quantity/state. | “재고조정 요청이 승인대기 상태인 Lot은 승인 또는 반려가 완료될 때까지 개봉, 사용등록, 추가 재고조정 요청 및 폐기요청 등 재고수량 또는 재고상태에 영향을 주는 업무를 수행할 수 없어야 한다.” or “폐기 요청에는 현재 재고수량을 시스템이 자동 표시하고 폐기사유를 필수로 입력해야 하며, 폐기 요청이 승인대기 상태인 Lot은 승인 또는 반려가 완료될 때까지 개봉, 사용등록, 재고조정 및 추가 폐기요청을 수행할 수 없어야 한다.” [URS-F-094, URS-F-100] |
| Official label target lacks APPROVED receipt state or UNOPENED/OPENED state. | “승인완료 상태이고 재고상태가 '미개봉(Unopened)' 또는 '개봉(Opened)'인 시약 및 표준품 Lot에 대해서만 공식 라벨을 출력할 수 있어야 한다.” [URS-F-114] |
| Label target is PENDING_APPROVAL, REJECTED, EXPIRED, EXHAUSTED, or DISPOSED. | “승인대기(Pending Approval), 반려(Rejected), 만료(Expired), 소진(Exhausted) 또는 폐기(Disposed) 상태의 Lot은 공식 라벨 출력 대상에서 제외되어야 한다.” [URS-F-115] |
| Location move target is not APPROVED or is DISPOSED, target location is inactive, or a second current location would exist. | “TESTER는 승인완료 상태이며 폐기되지 않은 Lot에 대해 현재 보관위치를 변경 등록할 수 있어야 한다.”, “비활성 상태의 보관위치는 신규 입고 등록 및 보관위치 변경 시 선택할 수 없어야 하며, 기존 기록에서는 기존 보관위치 정보가 유지되어야 한다.”, or “하나의 Lot은 동일 시점에 하나의 현재 보관위치만 가지도록 관리되어야 한다.” [URS-F-156, URS-F-160, URS-F-161] |

## 7. Electronic signatures, printing, labels, ledgers, and exports

### 7.1 Electronic signature transaction

Only an APPROVER can sign receipt, adjustment, and disposal decisions. The modal order is read-only signer, masked password, then explicit meaning. It must show the target and decision summary before commit. The server checks that the current session user is the signer and verifies only their currently stored password. It never stores or audits the password. [URS-F-037 to URS-F-047, URS-F-095, URS-F-101, URS-F-134]

On success append electronic_signature with signer_user_id, signer_name, signed_at, meaning Approved or Rejected, and permanent target linkage. Also append approval_request_history and audit_event in the same logical mutation. Rejection requires its reason before signature validation. An inactive user account must not remove any prior actor, signature, or history snapshot. [URS-F-039, URS-F-043, URS-F-046, URS-F-047, URS-F-124, URS-F-144]

### 7.2 Print and document rules

| Output | Eligible condition and role | Required contents |
| --- | --- | --- |
| Reagent ledger | All three roles can view and print. Reagent must render a (표준/일반) 시약 관리대장. | Item, manufacturer, Lot No., expiry, location, condition, dated receipt/use/current inventory/use description/user rows. [URS-F-110, URS-F-112] |
| Standard ledger | All three roles can view and print. | The same required ledger contents in 표준품 관리대장 format. [URS-F-111, URS-F-112] |
| Excel inventory or use export | All three roles can export the currently filtered result. | Data rows plus KST export timestamp, exporter user ID/name, and applied period/filter conditions. Write export audit event. [URS-F-113, URS-F-118] |
| Official label | TESTER may print only APPROVED and UNOPENED or OPENED Lots. All roles can preview only where the menu matrix allows. | management_no, type, item, manufacturer, Lot No., current quantity/UOM, location, condition, manufacturer expiry; OPENED adds opening date and actual usable expiry; barcode for management_no. [URS-F-114 to URS-F-117] |

PrintHeader always contains blue CI, document title, document number, output user, and KST output time. Use a white A4 print area and black document table. Hide application chrome. A ledger derived from an unapproved receipt displays DRAFT watermark plus reviewer and approver signature slots; official labels cannot be DRAFT because their eligibility requires approval. [design.md §10]

Document-number pattern is not defined in the URS. Default to RSMS-LEDGER-{management_no}-{YYYYMMDD} for ledgers and RSMS-LABEL-{management_no}-{YYYYMMDD} for labels, generated at render time with KST date. [URS 근거 없음, 기본값]

barcode_value equals management_no. Use an internal deterministic Code 128-compatible SVG rendering implementation and accept scanner keyboard input as a management_no lookup; no barcode symbology is mandated by the URS. [URS-F-117; URS 근거 없음, 기본값 for Code 128]

## 8. Dashboard and alarm behaviour

Dashboard KPI definition:

| KPI label | Count expression | Link |
| --- | --- | --- |
| 승인대기 | receipt_status = PENDING_APPROVAL | /inventory?receipt_status=PENDING_APPROVAL |
| 미개봉 | inventory_status = UNOPENED | /inventory?inventory_status=UNOPENED |
| 개봉 | inventory_status = OPENED | /inventory?inventory_status=OPENED |
| 유효기간 임박 | active alert rows, displayed by alert type and date | /alarms |
| 만료 | inventory_status = EXPIRED | /inventory?inventory_status=EXPIRED |
| 소진 | inventory_status = EXHAUSTED | /inventory?inventory_status=EXHAUSTED |
| 폐기 | inventory_status = DISPOSED | /inventory?inventory_status=DISPOSED |
| 재고 부족 | items where configured usable total <= minimum_stock_quantity | /alarms?alert_type=LOW_STOCK |

The alarm screen has a current-state list with filters alert_type, item_name, management_no, and location. Manufacturer expiry soon and post-open expiry soon remain separate rows and carry their individual expiry dates even when one Lot has both. EXPIRY, POST_OPEN_EXPIRY, LOW_STOCK, and current inventory status use Korean text labels, never colour alone. [URS-F-073 to URS-F-088, URS-N-003]

The assigned URS contains no acknowledgement, snooze, or persistent alarm-history requirement. Therefore the required alarm screen is a current KST calculation with manual refresh. If a later history panel is requested, query audit_event for relevant business actions and state snapshots by target management_no and occurred_at range; do not falsely claim it is a retained alarm history. [URS 근거 없음, 기본값]

## 9. Audit events

At a minimum, every audit row records actor, action, target record identifier, and action timestamp. For a data change it records before_value and after_value. When a reason is mandatory, it records reason. Values must be serialised deterministically without passwords. [URS-F-144]

Required event types for this specification:

| Event type | Target and data |
| --- | --- |
| ITEM_CREATED, ITEM_UPDATED, ITEM_INACTIVATED, MSDS_REGISTERED | item_id, before/after, reason where provided |
| RECEIPT_DRAFT_CREATED, RECEIPT_UPDATED, RECEIPT_SUBMITTED | management_no, before/after, requester |
| RECEIPT_APPROVED, RECEIPT_REJECTED, ELECTRONIC_SIGNATURE_RECORDED | management_no and request cycle, decision, signature metadata, rejection reason |
| LOT_OPENED | management_no, status/date before/after, opening actor |
| USE_REGISTERED, USE_INVALIDATED | management_no and use_id, quantities before/after, invalid reason |
| ADJUSTMENT_REQUESTED, ADJUSTMENT_APPROVED, ADJUSTMENT_REJECTED | adjustment_id, quantity/status before/after, reason and signature metadata |
| DISPOSAL_REQUESTED, DISPOSAL_APPROVED, DISPOSAL_REJECTED | disposal_id, status before/after, reason and signature metadata |
| LOCATION_MOVED | move_id and management_no, old/new paths, reason, actor/time |
| INVENTORY_EXPORTED, USAGE_EXPORTED, LEDGER_EXPORTED, LABEL_PRINTED | output kind, target or applied conditions, export/print actor/time |

Audit payload for a location move must explicitly hold before location, after location, move reason, actor, and occurrence time. [URS-F-144, URS-F-162]

## 10. Seed data required for a demonstrable workflow

All seed data is fictional education data. Seed only through the same validation and audit-compatible creation functions or mark the source as SYSTEM_SEED with timestamp. Never seed secrets beyond the project-wide required training default handled by the account owner.

| Seed case | Required purpose |
| --- | --- |
| Two items | One 시약 with detail 일반시약 and UOM mL, one 표준품 with detail RS and UOM mg. Exercise code prefixes, UOM validation, min stock, and max opened quantity. [URS-F-002 to URS-F-009, URS-F-050, URS-F-088] |
| Storage and MSDS | ACTIVE and INACTIVE manufacturer/location, at least two warehouse paths, one MSDS URL reference. Exercise retained snapshot and inactive blocking. [URS-F-013, URS-F-015, URS-F-150] |
| Receipt workflow | One DRAFT, one PENDING_APPROVAL, one REJECTED with an old cycle, and one APPROVED receipt. Make each management number deterministic and unique. [URS-F-019 to URS-F-047] |
| Inventory states | Approved UNOPENED, valid OPENED with post-open expiry, EXHAUSTED, EXPIRED with past usable date, and DISPOSED. Provide one use row with pre/post quantity and one INVALID use row. [URS-F-052 to URS-F-087] |
| Approval requests | One PENDING adjustment and one REJECTED disposal with reason/signature history, on non-conflicting Lots. [URS-F-089 to URS-F-103] |
| Query/output | One label-eligible OPENED Lot, one excluded EXPIRED Lot, ledger transactions, export metadata row, and barcode lookup value. [URS-F-104 to URS-F-118] |
| Warehouse | One moved APPROVED Lot with two immutable location_move rows and a current location at one hierarchy leaf. [URS-F-150 to URS-F-163] |

## 11. Source conflicts, gaps, and required orchestration decisions

1. URS-F-158 is an empty table row and URS-F-159 to URS-F-163 are parser-damaged dash bullets in URS_STATUS.json. Their following Korean prose defines the intended semantics. This specification maps them as follows without editing source or central state: F-158 latest location reflected in inventory/detail/monitoring; F-159 historic locations retained and queryable; F-160 inactive location unavailable for receipt/move with historic retention; F-161 one current location; F-162 location-move audit; F-163 monitor refresh after receipt approval, move, and disposal. The orchestrator should correct source extraction before final traceability validation.
2. The source repeats heading “7.1.10.감사추적 기능 요구사항” above storage monitoring. Its content is storage monitoring and is implemented as URS-F-150 to URS-F-163.
3. URS-F-050 does not define whether “동일 품목의 총 개봉 수량” means current usable opened quantity, historical opened quantity, Lot count, or a required default limit. This specification adopts a nullable per-item current usable opened-quantity cap. The orchestrator must record this as a default decision.
4. URS-F-088 does not state whether expired/disposed stock counts toward minimum stock. This specification uses approved usable stock only. The orchestrator must record this as a default decision.
5. URS-F-006 and URS-F-019 prescribe four-digit patterns but no overflow treatment or concurrency policy. This specification rejects exhaustion and requires an atomic sequence and request_id idempotency. The orchestrator must record those defaults.
6. URS-F-015 omits a binary MSDS storage system and URS-F-117 omits barcode symbology. This specification uses stored document URL references and deterministic Code 128-compatible rendering, both defaults.
7. D1 owns baseline master-data screens, while URS-F-050 and URS-F-088 require ADMIN-configurable fields needed by D2 workflow checks. The orchestrator must assign item maximum_opened_quantity and minimum_stock_quantity columns and API ownership before implementation.
8. URS_STATUS assigns URS-F-156 to builder-d3 but assigns related move storage, F-157 and F-158 to F-163, to builder-d2. One builder must own the atomic location-move API and its current-location projection; the other must consume it only.

## 12. Coverage map

| Functional IDs | Specification section |
| --- | --- |
| URS-F-002 to URS-F-009, URS-F-013, URS-F-015 | §§3.2 to 3.3, §6 P3, §10 |
| URS-F-019 to URS-F-022, URS-F-026 to URS-F-033 | §§3.4, 4.1, 5.1, 6 P2 to P3 |
| URS-F-034 to URS-F-047 | §§3.5, 4.1, 6 P4, 7.1, 9 |
| URS-F-048 to URS-F-072 | §§3.5, 4.2 to 4.3, 5.1 to 5.2, 6 P5 |
| URS-F-073 to URS-F-088 | §§4.2, 5.2 to 5.3, 8 |
| URS-F-089 to URS-F-103 | §§3.5, 4.3, 5.1, 6 P4 and P6, 7.1 |
| URS-F-104 to URS-F-118 | §§2, 3.6, 6 P6, 7.2, 8, 10 |
| URS-F-124, URS-F-134 to URS-F-139 | §§1, 3.1, 3.4, 3.5, 4.1, 6 P1 to P2, 7.1 |
| URS-F-144 | §§1, 3.5, 9 |
| URS-F-150 to URS-F-163 | §§2, 3.3 to 3.5, 4.3, 6 P6, 9 to 11 |
