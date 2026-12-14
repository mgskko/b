export function Steps({ current }: { current: 1 | 2 | 3 }) {
  const labels = ['푸스카스', '발롱도르', '확인·제출']
  return (
    <ol className="steps">
      {labels.map((l, i) => (
        <li key={l} className={i + 1 === current ? 'cur' : i + 1 < current ? 'done' : ''}>
          <span>{i + 1}</span>
          {l}
        </li>
      ))}
    </ol>
  )
}
