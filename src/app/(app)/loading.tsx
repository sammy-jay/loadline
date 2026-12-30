/** Shown the moment a menu item is clicked, while its records load. */
export default function Loading() {
  return (
    <div className="ghost-page" role="status">
      <span className="sr">Loading</span>
      <div className="top ghost-top"><i style={{ width: 150, height: 18 }} /><span className="grow" /><i style={{ width: 200, height: 32 }} /><i style={{ width: 110, height: 32 }} /></div>
      <div className="kpis">{[70, 96, 84, 60].map((w) => <div key={w}><i style={{ width: w * 0.8, height: 10 }} /><i style={{ width: w, height: 22, marginTop: 10 }} /></div>)}</div>
      <div className="ghost-rows">{[38, 30, 44, 34, 41, 28, 36].map((w) => <div key={w}><i style={{ width: `${w}%`, height: 12 }} /><i style={{ width: "14%", height: 12 }} /><i style={{ width: "9%", height: 12 }} /></div>)}</div>
    </div>
  );
}
