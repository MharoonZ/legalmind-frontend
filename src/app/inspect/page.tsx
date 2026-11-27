import QuestionTester from "@/components/question-tester";
export default function Inspect() {
  // `legacy-tool` scopes the retained tools' element styles away from the product UI.
  return (
    <div className="legacy-tool">
      <QuestionTester />
    </div>
  );
}
