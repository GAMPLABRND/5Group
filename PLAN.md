# 구현 계획

## 1. 시스템 개요와 핵심 흐름

시스템 제목은 `CSV실습과정 5조 실험실 재고관리(시약, 표준품)`으로 정하였다. Next.js App Router와 TypeScript로 웹 화면과 서버 API를 구현하고 Google Sheets를 영속 저장소로 사용한다. 사용자는 시약 또는 표준품 기준정보를 선택하여 Lot 입고기록을 작성하고, 검토자가 전자서명으로 승인 또는 반려한다. 승인된 Lot만 개봉, 사용, 재고조정, 폐기, 보관위치 이동의 대상이 된다. 모든 계산, 상태 전이, 권한, 차단, 전자서명 비밀번호 확인은 서버에서 다시 검사한다. [URS §2, URS-F-001부터 URS-F-163]

핵심 흐름은 다음과 같다.

1. `ADMIN`이 사용자, 품목, 제조사, 보관위치 기준정보를 관리한다.
2. `TESTER`가 입고기록을 임시저장하고 승인요청한다.
3. `APPROVER`가 상세를 확인하고 본인 비밀번호를 다시 입력하여 승인 또는 반려한다.
4. 승인된 Lot의 현재 재고를 생성하고 `TESTER`가 개봉과 사용을 등록한다.
5. 재고조정과 폐기는 요청 후 `APPROVER` 전자서명으로 반영한다.
6. 재고, 유효기간, 대시보드, 알람, 창고, 관리대장, 라벨과 감사추적은 저장된 최신 값을 다시 조회한다.
7. 물리 삭제는 제공하지 않고 상태 전환, 전후 값, 사유, 행위자와 시각을 감사추적에 남긴다.

## 2. 역할과 권한

| 역할 코드 | 역할명 | 주요 권한 | 주요 제한 | URS |
|---|---|---|---|---|
| `ADMIN` | 관리자 | 사용자 계정, 품목, 제조사, 보관위치 기준정보 관리, 전체 조회, 관리대장과 감사추적 출력 | 입고 작성, 개봉, 사용, 조정과 폐기 요청, 승인과 반려를 수행하지 않음 | URS §6.1, §6.3, URS-F-001부터 URS-F-015, URS-F-119부터 URS-F-133 |
| `TESTER` | 사용자 | 입고 작성과 승인요청, 반려기록 재요청, 개봉, 사용, 본인 사용기록 무효, 조정과 폐기 요청, 보관위치 이동, 관리대장과 라벨 출력 | 승인과 반려, 계정과 기준정보 변경을 수행하지 않음 | URS §6.1, §6.3, URS-F-016부터 URS-F-033, URS-F-048부터 URS-F-072, URS-F-089부터 URS-F-103, URS-F-156부터 URS-F-163 |
| `APPROVER` | 검토자 | 입고, 조정, 폐기 요청 조회와 전자서명 승인 또는 반려, 전체 조회, 관리대장과 감사추적 출력 | 사용자와 기준정보 관리, 입고 작성, 개봉, 사용을 수행하지 않음 | URS §6.1, §6.3, URS-F-034부터 URS-F-047, URS-F-089부터 URS-F-103 |

`URS-F-119`의 `슈퍼바이저 이상`은 정의된 역할이 아니므로 §6.3 권한 매트릭스를 정본으로 적용한다. 화면에서 버튼을 숨기는 것과 별도로 페이지와 API가 서버 세션 역할을 검사한다.

## 3. 계정표

URS에 실제 계정 정보가 없으므로 역할별 교육용 계정 한 개를 생성한다. 빠른 QA 기간에는 사용자 요청에 따라 모든 계정의 비밀번호를 `1234`로 고정하고 최초 로그인 변경, 복잡성, 최근 5개 이력과 90일 만료를 적용하지 않는다. 로그인 직후 역할별 메인 화면과 업무 기능에 접근한다. 본 예외는 URS-F-125부터 URS-F-129와 불일치하므로 정식 검증 전에 해제하거나 URS를 개정해야 한다. [URS 개정 대상]

| 계정 ID | 이름 | 역할 코드 | 역할명 | 초기 비밀번호 | URS |
|---|---|---|---|---|---|
| `admin` | 관리자 | `ADMIN` | 관리자 | `1234` | URS-E-001, URS 근거 없음, 기본값 |
| `tester` | 사용자 | `TESTER` | 사용자 | `1234` | URS-E-001, URS 근거 없음, 기본값 |
| `approver` | 검토자 | `APPROVER` | 검토자 | `1234` | URS-E-001, URS 근거 없음, 기본값 |

## 4. 메뉴와 화면 권한

| 메뉴 | 경로 | 허용 역할 | 기능 | URS |
|---|---|---|---|---|
| 메인 | `/` | 전체 | 승인대기, 재고부족, 유효기간임박, 만료 KPI와 조건별 재고 또는 알람 목록 연결 | URS-F-074부터 URS-F-076, URS-F-073 범위 제외 |
| 기준정보 | `/master-data` | 전체 조회, `ADMIN` 변경 | 품목, 제조사, 보관위치, MSDS, 개봉수량 한도, 최소재고 | URS-F-001부터 URS-F-015, URS-F-050, URS-F-088 |
| 입고등록 | `/receipts` | `TESTER` | 입고 임시저장, 수정, 승인요청과 재요청 | URS-F-016부터 URS-F-033, URS-F-045 |
| 승인관리 | `/approvals` | `APPROVER` 처리, `ADMIN` 조회, `TESTER` 본인 조회 | 입고, 조정, 폐기 승인과 반려 전자서명 | URS-F-034부터 URS-F-047, URS-F-089부터 URS-F-103 |
| 재고조회 | `/inventory` | 전체 | 복합 조회, Lot 상세, 이력, 바코드 조회 | URS-F-104부터 URS-F-109, URS-F-117 |
| 사용등록 | `/usage` | `TESTER` | 개봉, 사용, 본인 사용기록 무효 | URS-F-048부터 URS-F-072 |
| 재고조정과 폐기 | `/inventory-actions` | 전체 조회, `TESTER` 요청 | 조정과 폐기 요청 및 결과 | URS-F-089부터 URS-F-103 |
| 창고 모니터링 | `/warehouse` | 전체 조회, `TESTER` 이동 | 위치 계층, 배치, 검색, 이동이력 | URS-F-150부터 URS-F-163 |
| 관리대장 | `/ledgers` | 전체 | 시약과 표준품 관리대장, 인쇄, 외부 파일 저장 | URS-F-110부터 URS-F-113, URS-F-118 |
| 라벨 출력 | `/labels` | 전체 미리보기, `TESTER` 출력 | 출력조건 검사, 라벨, 관리번호 바코드 | URS-F-114부터 URS-F-117 |
| 알람 | `/alarms` | 전체 | 유효기간 임박, 만료, 재고 부족 | URS-F-077부터 URS-F-088 |
| 감사추적 | `/audit` | 전체 조회, `ADMIN`과 `APPROVER` 보고서 출력 | 조건 조회, 상세, 보고서 | URS-F-141부터 URS-F-149 |
| 비밀번호 변경 | `/password` | 빠른 QA에서 비활성 | 고정 비밀번호 운영으로 메인 화면에 이동 | URS-F-126부터 URS-F-129, URS 개정 대상 |
| 관리자 설정 | `/admin` | `ADMIN` | 계정, 역할, 상태, 잠금, 초기화 | URS-F-120부터 URS-F-130 |
| 사용자 정보 | `/users-info` | 전체 | URS §6.2에 명시된 5조 실습 참여 교육생 성명과 소속 안내 | URS §6.2 |

## 5. Google Sheets 스키마

모든 탭의 첫 열은 `id`이다. 기존 행을 물리 삭제하지 않는다. 시각은 ISO 문자열로 저장하고 화면과 출력에서 `lib/kst.ts`로 KST를 표시한다. `AUDIT`는 추가만 허용한다.

| 탭 | 헤더 | 쓰는 흐름 | 소유 역할 | URS |
|---|---|---|---|---|
| `USERS` | `id,user_id,name,password,role,status,lock_state,failed_login_count,password_state,must_change_password,password_changed_at,password_expires_at,created_at,updated_at` | 로그인, 사용자 관리, 전자서명 확인 | D1 | URS-F-120부터 URS-F-134 |
| `PASSWORD_HISTORY` | `id,user_id,password,changed_at` | 최근 정상 비밀번호 5개 검사 | D1 | URS-F-128 |
| `SESSIONS` | `id,user_id,role,created_at,last_activity_at,invalidated_at,invalidated_reason` | httpOnly 세션 ID, 15분 비활동 차단, 즉시 무효화 | D1 | URS-F-131부터 URS-F-133 |
| `TRAINING` | `id,user_id,role,training_topic,completed_at,recorded_by_user_id,status` | 역할별 교육 이력 | D4 시드, D1 접근검사 | URS-L-002 |
| `ITEMS` | `id,item_code,item_type,detail_category,item_name,base_uom,storage_condition,storage_condition_detail,maximum_opened_quantity,minimum_stock_quantity,active_status,created_by,created_at,updated_by,updated_at,base_quantity,manufacturer_id,manufacturer_name` | 품목 기준정보, 1 EA당 기본 수량, 연결 제조사와 자동 코드 | D1 | URS-F-001부터 URS-F-010, URS-F-013, URS-F-050, URS-F-088, URS 개정 대상 |
| `MANUFACTURERS` | `id,manufacturer_name,active_status,created_by,created_at,updated_by,updated_at` | 제조사 기준정보 | D1 | URS-F-010, URS-F-013 |
| `LOCATIONS` | `id,warehouse,rack,column,level,display_path,active_status,created_by,created_at,updated_by,updated_at` | 보관위치 기준정보와 계층 | D1 | URS-F-011, URS-F-013, URS-F-150 |
| `MSDS` | `id,item_id,document_name,reference_url,registered_by,registered_at,active_status` | 품목 MSDS URL 참조 | D1 | URS-F-015 |
| `LOTS` | `id,request_id,management_no,item_id,item_code,item_type,detail_category,item_name,manufacturer_id,manufacturer_name,lot_no,receipt_date,manufacturer_expiry_date,receipt_quantity,uom,storage_condition,storage_condition_detail,post_open_use_period_days,receipt_status,approval_requested_by,approval_requested_at,created_by,created_by_name,created_at,updated_by,updated_at,current_quantity,inventory_status,opened_at,opened_by,opened_by_name,post_open_expiry_date,actual_usable_expiry_date,current_location_id,current_location_path,pending_adjustment_id,pending_disposal_id,rejection_reason,receipt_ea,base_quantity` | EA 입고기록, 기본 UOM 스냅샷과 현재 Lot 투영 | D2 | URS-F-016부터 URS-F-109, URS-F-135부터 URS-F-140, URS-F-150부터 URS-F-163, URS 개정 대상 |
| `APPROVALS` | `id,request_id,request_type,target_id,management_no,cycle_no,requested_by,requested_by_name,requested_at,decision,decision_reason,decision_by,decision_by_name,decision_at,signature_id` | 입고, 조정, 폐기 요청과 처리 이력 | D3 | URS-F-033부터 URS-F-047, URS-F-089부터 URS-F-103 |
| `ESIGNATURES` | `id,request_id,target_type,target_id,management_no,signer_user_id,signer_name,signed_at,meaning,password_verified_at` | 전자서명 영구 연결 | D3 | URS-F-037부터 URS-F-047, URS-F-095, URS-F-101 |
| `OPENINGS` | `id,request_id,management_no,opened_at,opened_by,opened_by_name,prior_status,resulting_status,post_open_expiry_date,actual_usable_expiry_date` | Lot 개봉 1회 기록 | D2 | URS-F-048부터 URS-F-055 |
| `USAGE` | `id,request_id,management_no,quantity,uom,use_description,used_by,used_by_name,used_at,pre_quantity,post_quantity,status,invalid_reason,invalidated_by,invalidated_at` | 사용, 재고 차감, 무효 이력 | D2 | URS-F-056부터 URS-F-072 |
| `ADJUSTMENTS` | `id,request_id,management_no,pre_quantity,adjusted_quantity,uom,adjustment_reason,status,requested_by,requested_by_name,requested_at,rejection_reason,decided_by,decided_by_name,decided_at,signature_id,post_quantity` | 재고조정 요청과 결과 | D2 생성, D3 결정 | URS-F-089부터 URS-F-098 |
| `DISPOSALS` | `id,request_id,management_no,pre_quantity,disposal_reason,pre_inventory_status,status,requested_by,requested_by_name,requested_at,rejection_reason,decided_by,decided_by_name,decided_at,signature_id` | 폐기 요청과 결과 | D2 생성, D3 결정 | URS-F-099부터 URS-F-103 |
| `LOCATION_MOVES` | `id,request_id,management_no,from_location_id,from_location_path,to_location_id,to_location_path,move_reason,moved_by,moved_by_name,moved_at` | 보관위치 이동이력 | D2 | URS-F-156부터 URS-F-163 |
| `IDEMPOTENCY` | `id,key,actor_id,action,request_hash,target_id,status,response_json,created_at,completed_at` | 동일 저장 재시도 중복 방지 | D1부터 D4 공통 | URS-I-003 |
| `AUDIT` | `id,category,actor_id,actor_name,role,action,target,before_value,after_value,reason,timestamp_kst` | 보안, 데이터 변경, 출력과 추출 감사추적 | D1부터 D4 공통, D4 조회 | URS-F-141부터 URS-F-149 |

## 6. 상태 머신과 계산

### 6.1 입고 상태

| 현재 상태 | 허용 다음 상태 | 역할 | 서버 조건 |
|---|---|---|---|
| 없음 | `DRAFT`, 임시저장 | `TESTER` | 관리번호를 자동 생성하고 작성자와 시각을 서버에서 부여함 |
| `DRAFT` | `DRAFT`, `PENDING_APPROVAL` | 작성 `TESTER` | 본인 기록이며 전체 필수값과 형식이 유효함 |
| `REJECTED` | `DRAFT`, `PENDING_APPROVAL` | 작성 `TESTER` | 기존 요청과 반려 이력을 보존하고 새 주기를 추가함 |
| `PENDING_APPROVAL` | `APPROVED`, `REJECTED` | `APPROVER` | 본인 비밀번호 재확인, 반려 시 사유 필수 |
| `APPROVED` | 없음 | 없음 | 직접 수정과 물리 삭제를 차단함 |

### 6.2 재고 상태

재고 상태 우선순위는 `DISPOSED` 다음 `EXPIRED` 다음 `EXHAUSTED` 다음 `OPENED` 다음 `UNOPENED`이다. 제조사 유효기간과 실제 사용가능기한은 해당 날짜까지 유효하며 다음 날 00시 KST부터 만료로 판정한다.

| 상태 코드 | 한국어 표시 | 판정 |
|---|---|---|
| `UNOPENED` | 미개봉 | 승인, 양수 재고, 개봉 이력 없음 |
| `OPENED` | 개봉 | 승인, 양수 재고, 개봉 이력 있음 |
| `EXHAUSTED` | 소진 | 현재 재고 0 |
| `EXPIRED` | 만료 | 현재 KST 날짜가 실제 사용가능기한 다음 날 이후 |
| `DISPOSED` | 폐기 | 폐기 승인 완료 |

개봉 후 사용기한은 개봉일에 일 단위 사용기간을 더한다. 실제 사용가능기한은 개봉 전 제조사 유효기간이고, 개봉 후에는 제조사 유효기간과 개봉 후 사용기한 중 빠른 날짜이다. 제조사 유효기간 임박은 잔여 1일부터 30일, 개봉 후 사용기한 임박은 잔여 1일부터 7일이다.

입고 EA 수량은 0보다 큰 정수로 저장하고 총 입고수량과 승인 시 현재 재고는 `EA × 1 EA당 기본 수량`으로 서버에서 계산한다. EA 단위 계산 결과는 정수로 저장한다. 그 외 UOM은 입력 소수점 이하 3자리까지 허용한다. 계산 결과가 3자리를 넘으면 네 번째 자리에서 반올림한다. 사용수량은 0보다 크고 현재 재고 이하여야 한다. 재고조정 후 수량은 0 이상이어야 한다.

## 7. 서버 차단 규칙

1. 세션 없음, 역할 불일치, 다른 TESTER의 기록 변경은 401 또는 403으로 차단하고 메인 이동 안내를 표시한다. [URS §6.3]
2. 빠른 QA 모드에서는 비밀번호 상태를 `CURRENT`로 고정하고 변경과 만료를 적용하지 않는다. 정식 검증 모드에서는 이 예외를 해제하고 임시 또는 만료 비밀번호 세션의 업무 API를 차단해야 한다. [URS-F-126, URS-F-129, URS 개정 대상]
3. 입고, 승인, 개봉, 사용, 조정, 폐기, 이동과 감사추적의 물리 삭제 API를 만들지 않는다. [URS-F-135, URS-F-145, URS-F-149]
4. 자동 ID, 관리번호, 품목코드, 사용자와 시각, 계산수량, 상태, 서명자는 클라이언트 값을 신뢰하지 않는다. [URS-F-007, URS-F-019부터 URS-F-021, URS-F-136]
5. 승인대기와 승인완료 입고의 수정, 사용기록 직접 수정, 승인 없는 Lot의 개봉과 사용을 차단한다. [URS-F-035, URS-F-048, URS-F-056, URS-F-069, URS-F-137]
6. 승인대기 조정 또는 폐기가 있으면 개봉, 사용, 추가 조정과 폐기를 차단한다. [URS-F-094, URS-F-100]
7. 공식 라벨은 승인완료이고 미개봉 또는 개봉인 Lot만 허용한다. [URS-F-114, URS-F-115]
8. 보관위치 이동은 승인완료이고 폐기되지 않은 Lot과 활성 위치만 허용하며 한 Lot의 현재 위치는 하나만 유지한다. [URS-F-156, URS-F-160, URS-F-161]
9. 모든 변경 요청은 `request_id`를 받아 동일 행위와 요청 본문이면 기존 결과를 반환하고 다른 본문이면 409로 차단한다. [URS-I-003]
10. Sheets 저장이나 감사추적 기록 실패 시 성공으로 표시하지 않고 한국어 오류를 반환한다. [URS-I-002]

## 8. 파일 소유권

| 역할 | 생성 또는 수정 경로 | 금지 경로 | 의존 입력 |
|---|---|---|---|
| 오케스트레이터 | `types.ts`, `lib/*`, `app/layout.tsx`, `components/*`, `app/globals.css`, `package.json`, `PLAN.md`, `IMPLEMENTED.md`, `DECISIONS.md`, `CHANGELOG.md`, `harness/state/*`, `docs/generated/*` | 역할별 앱과 API의 업무 구현 | 전체 SPEC과 역할 완료 JSON |
| D1 | `app/login/**`, `app/admin/**`, `app/password/**`, `app/master-data/**`, `app/api/login/**`, `app/api/logout/**`, `app/api/admin/**`, `app/api/password/**`, `app/api/master-data/**` | 공유 파일, D2부터 D4 경로 | `PLAN.md`, `SPEC_A.md`, 공유 타입과 스키마 |
| D2 | `app/receipts/**`, `app/inventory/**`, `app/usage/**`, `app/inventory-actions/**`, `app/warehouse/**`, `app/api/receipts/**`, `app/api/lots/**`, `app/api/uses/**`, `app/api/inventory-actions/**`, `app/api/warehouse/**` | 공유 파일, D1, D3, D4 경로 | `PLAN.md`, `SPEC_B.md`, D1 기준정보 API |
| D3 | `app/approvals/**`, `app/ledgers/**`, `app/labels/**`, `app/print/**`, `app/api/approvals/**`, `app/api/print/**`, `app/api/labels/**` | 공유 파일, D1, D2, D4 경로 | `PLAN.md`, `SPEC_B.md`, D2 업무 탭과 API |
| D4 | `app/audit/**`, `app/alarms/**`, `app/users-info/**`, `app/page.tsx`, `app/api/audit/**`, `app/api/alarms/**`, `app/api/dashboard/**`, `app/api/export/**`, `app/api/seed/**`, `README.md` | 공유 파일, D1부터 D3 경로 | `PLAN.md`, `SPEC_C.md`, 전체 탭 헤더 |

조항 구현 소유자는 D1이 URS-F-001부터 URS-F-015와 URS-F-119부터 URS-F-134, D2가 URS-F-016부터 URS-F-033, URS-F-048부터 URS-F-072, URS-F-104부터 URS-F-109, URS-F-135부터 URS-F-140, URS-F-150부터 URS-F-163, D3가 URS-F-034부터 URS-F-047, URS-F-089부터 URS-F-103, URS-F-110부터 URS-F-112, URS-F-114부터 URS-F-117, D4가 URS-F-073부터 URS-F-088, URS-F-113, URS-F-118, URS-F-141부터 URS-F-149이다.

## 9. 시스템 고유 결정

| 결정 | 적용 | URS |
|---|---|---|
| 동일 품목 총 개봉 수량 | 설정값이 있으면 만료와 폐기를 제외한 개봉 Lot의 현재 재고 합계에 신규 개봉 Lot 현재 재고를 포함하여 한도를 검사함 | URS-F-050, URS 근거 없음, 기본값 |
| 최소 재고 | 설정값이 있으면 승인되고 만료와 폐기가 아닌 Lot의 현재 재고 합계를 기준으로 부족 여부를 판정함 | URS-F-088, URS 근거 없음, 기본값 |
| MSDS | 바이너리 파일을 저장하지 않고 품목별 문서명과 URL 참조를 저장함 | URS-F-015, URS 근거 없음, 기본값 |
| 바코드 | 관리번호 문자열을 결정적 Code 128 호환 SVG로 표시하고 스캐너 키보드 입력을 관리번호 조회로 처리함 | URS-F-117, URS 근거 없음, 기본값 |
| 순번 초과 | 4자리 순번이 소진되면 형식을 늘리지 않고 저장을 차단함 | URS-F-006, URS-F-019, URS 근거 없음, 기본값 |
| 교육 이력 | 시드 계정에 `교육용 시드`로 명시한 이수완료 모의 기록을 넣음 | URS-L-002, URS 근거 없음, 기본값 |
| 감사 이벤트와 멱등성 | 중앙 이벤트 코드, 정렬된 JSON 전후 값, `request_id` 해시를 사용함 | URS-F-141부터 URS-F-149, URS-I-003, URS 근거 없음, 기본값 |

## 10. 대시보드와 알람

대시보드는 승인대기, 재고 부족, 유효기간 임박, 만료를 최신 서버 조회마다 집계한다. KPI 선택 시 관련 조건을 가진 재고조회 또는 알람 화면으로 이동한다. 자동 폴링은 만들지 않고 수동 새로고침을 제공한다. 미개봉, 개봉, 소진, 폐기 Lot 수 카드는 D-017에 따라 범위에서 제외한다. [URS-F-074부터 URS-F-088, URS-F-073 범위 제외]

알람 목록은 `alert_type`, 품목명, 관리번호, 보관위치를 함께 필터할 수 있다. 같은 Lot에 제조사 유효기간과 개봉 후 사용기한 알람이 모두 적용되면 서로 다른 행으로 표시한다. 상태는 색과 한국어 상태명을 함께 표시한다.

## 11. 구현 순서와 통합 의존성

1. 오케스트레이터가 역할, 스키마, 세션, 감사추적, KST, 수량과 멱등성 공통 계약을 고정한다.
2. D1부터 D4가 소유 경로를 동시에 구현한다. D1은 기준정보 API를, D2는 Lot과 거래 API를, D3는 결정과 출력 API를, D4는 시드와 조회 집계를 제공한다.
3. 오케스트레이터가 import, 탭 헤더, 상태 코드, 메뉴, 역할, 변경 API의 감사추적을 대조한다.
4. 모든 기능 조항에 실제 파일, 화면 또는 API, source 증거를 연결한다.
5. `harness:sync`, 최종 하네스, Sheets, lint, build를 실행하고 환경이 연결되면 실제 ID를 사용한 시드부터 감사추적까지 스모크를 수행한다.
