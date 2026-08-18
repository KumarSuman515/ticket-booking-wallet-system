export default function Spinner({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const cls = { sm: 'h-4 w-4', md: 'h-8 w-8', lg: 'h-12 w-12' }[size];
  return (
    <div className={`${cls} animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600`} />
  );
}

export function PageSpinner() {
  return (
    <div className="flex justify-center items-center min-h-[40vh]">
      <Spinner size="lg" />
    </div>
  );
}
