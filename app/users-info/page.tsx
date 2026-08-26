import { Card, NoticeBox, PageTitle, Table, Td } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { APP_NAME } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

const PARTICIPANTS = [
  { name: "서명원", organization: "주식회사제뉴원사이언스" },
  { name: "정지운", organization: "HL지노믹스" },
  { name: "전현선", organization: "(주)종근당" },
  { name: "성원용", organization: "(주)대웅제약" },
  { name: "이윤진", organization: "한림제약(주)" },
  { name: "조교식", organization: "(주)제뉴파마" },
];

export default async function UsersInfoPage() {
  await requireRole(["ADMIN", "TESTER", "APPROVER"]);
  return (
    <div>
      <PageTitle title="사용자 정보" description={`${APP_NAME} 실습 참여 교육생 정보입니다.`} />
      <NoticeBox title="실습 참여 교육생 안내">아래 명단은 URS의 사용자 정보 화면 설명에 명시된 현재 실습 참여 교육생입니다. 시스템 로그인 계정과 역할은 관리자 설정에서 별도로 관리합니다.</NoticeBox>
      <Card title="실습 참여 교육생">
        <Table columns={[
          { label: "No.", width: "90px", align: "center" },
          { label: "성명", width: "180px" },
          { label: "소속" },
        ]}>
          {PARTICIPANTS.map((participant, index) => (
            <tr key={participant.name}>
              <Td align="center" num nowrap>{index + 1}</Td>
              <Td>{participant.name}</Td>
              <Td clamp={2}>{participant.organization}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
