import { useNavigate, useParams } from "react-router-dom";
import EnhancedLists from "./EnhancedLists";

export default function ListDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  return (
    <EnhancedLists
      key={id}
      requestedId={Number(id)}
      onNavigate={next => navigate(next ? "/lists/" + next : "/lists", { replace: true })}
    />
  );
}
