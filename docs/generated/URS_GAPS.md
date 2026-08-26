# URS gaps와 환경 검증 대기

생성 시각: 2026-08-26T15:13:01+09:00
상태 지문: 38e060dcbb675aadb4a4d30a6b089fa7e14e23530b61daac920c24103ca026bf

## 기능 gap

### URS-F-073

- 요구사항: 사용자는 메인 대시보드에서 승인대기, 미개봉, 개봉, 유효기간 임박, 만료, 소진 및 폐기 Lot 수를 구분하여 확인할 수 있어야 한다.
- 상태: 미구현
- 사유: 사유가 기록되지 않았습니다.
- 다음 조치: 다음 조치가 기록되지 않았습니다.

## 환경 검증 대기

- browser_smoke: not_run
- deployment_smoke: not_run
- sheets_smoke_notes: 실제 Google Sheet에서 시드, TESTER 로그인과 비밀번호 변경, 입고 저장과 재조회, 동일 request_id 멱등 재호출, 임시저장 Lot 개봉 차단, 감사추적 조회와 삭제 차단을 확인하고 admin과 tester 초기 비밀번호를 1234로 복원함.
- browser_smoke_notes: 실제 브라우저 UI와 5초 성능 측정은 실행하지 않음.
- deployment_smoke_notes: Vercel 배포는 릴리스 경계에 따라 실행하지 않음.
