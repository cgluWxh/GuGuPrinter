import { useState } from 'react'
import { HAS_URL_TEXT, useStore } from '../store'
import { unlock } from '../lib/audio'
import logo from '../assets/logo-transparent.png'
import mutedIcon from '../assets/muted.svg'
import volumeIcon from '../assets/volume.svg'

/**
 * 开场弹窗。存在的唯一技术理由: 浏览器的自动播放策略要求
 * AudioContext 在真实用户手势里创建/resume, 否则步进声全都是静的。
 * 顺手让它承担「按下开机键」的角色, 于是这个限制反而变成了仪式感。
 */
export default function Splash() {
  const start = useStore((s) => s.start)
  const storedMuted = useStore((s) => s.muted)
  const [muted, setMuted] = useState(storedMuted)

  const go = () => {
    unlock()          // 必须在这个同步调用栈里
    start(muted)
  }

  return (
    <div className="splash">
      <div className="card">
        <button
          className="sound-toggle"
          type="button"
          aria-label={muted ? '打开声音' : '静音'}
          title={muted ? '打开声音' : '静音'}
          onClick={() => setMuted((value) => !value)}
        >
          <img src={muted ? mutedIcon : volumeIcon} alt="" />
        </button>
        <img className="art" src={logo} alt="咕咕机" />
        <h1>咕咕机</h1>
        {HAS_URL_TEXT && <p>你收到了一张咕咕纸条！打印出来看看吧！</p>}
        <button className="start-button" onClick={go}>
          {HAS_URL_TEXT ? '看看' : '开机'}
        </button>
      </div>
    </div>
  )
}
