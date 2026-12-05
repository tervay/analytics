export const LiveDot = ({ large = false }: { large?: boolean }) => (
  <span
    aria-hidden="true"
    className={`relative shrink-0 rounded-full bg-live ${large ? 'size-3' : 'size-2'}`}
  >
    <span className="absolute inset-0 animate-ping rounded-full bg-live opacity-60" />
  </span>
);
