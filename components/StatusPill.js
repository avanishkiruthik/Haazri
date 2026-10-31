export const STATUS = { P: 'Present', A: 'Absent', L: 'Late' };

// Shows the letter as well as the colour, so it can be read without colour.
export function StatusPill({ s }) {
  return (
    <span className={`st ${s}`}>
      <i>
        <b>{s}</b>
      </i>
      {STATUS[s]}
    </span>
  );
}
