import { useStore } from '../store'
import { unlock } from '../lib/audio'

/**
 * 开场弹窗。存在的唯一技术理由: 浏览器的自动播放策略要求
 * AudioContext 在真实用户手势里创建/resume, 否则步进声全都是静的。
 * 顺手让它承担「按下开机键」的角色, 于是这个限制反而变成了仪式感。
 */
export default function Splash() {
  const start = useStore((s) => s.start)

  const go = (muted) => {
    unlock()          // 必须在这个同步调用栈里
    start(muted)
  }

  return (
    <div className="splash">
      <div className="card">
        <div className="art">🖨️</div>
        <h1>咕咕机</h1>
        <p>打字就会一行行印出来。<br />开着声音更像那台机器——步进电机的 chi chi 声。</p>
        <div className="btns">
          <button onClick={() => go(false)}>开机（带声音）</button>
          <button className="ghost" onClick={() => go(true)}>静音开机</button>
        </div>
        <small>浏览器要求先有一次点击才允许播放声音</small>
      </div>
    </div>
  )
}
