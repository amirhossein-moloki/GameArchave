import { GameEditor } from "@/components/admin/game-editor";

export default async function EditAdminGamePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <GameEditor gameId={Number(id)} />;
}
