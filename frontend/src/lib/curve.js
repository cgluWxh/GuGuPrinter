import { DS, READ_WINDOW, RAMP, COIL_R0, COIL_GAP, COIL_RMIN, SWAY_AMP } from './config'

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * 沿弧长积分曲率得到中心线。纸从出纸口向上走, 向后(远离相机)盘卷。
 * 曲率 κ(d) 由「阅读需求」决定: 出纸口上方 READ_WINDOW 内近乎为 0,
 * 之后爬升到 1/r 开始盘卷。转角不设上限 —— 纸越长圈数越多, 想卷多乱就多乱。
 * r 随圈数向内收缩(每圈 COIL_GAP), 所以卷再多也不自相交。
 *
 * straighten: 0=自然卷曲, 1=完全拉平。整个过程弧长严格守恒。
 *
 * 拉平的做法是「把盘卷的起点朝纸尖外面推」, 不是「把曲率整体缩小」。
 * 缩小曲率等于把卷曲半径撑大, 中途尾巴会往后甩出去十几厘米捅穿软木板;
 * 推起点则让卷曲保持原半径、从纸尾滑出去, 后伸量始终不超过一个卷的直径。
 * 手上拽紧一条小票时也正是这个样子: 卷不是变松, 是被拉没了。
 *
 * 曲线活在 YZ 平面内 (X 是恒定的纸宽轴), 所以不需要 parallel transport。
 * @returns {{pts: Float32Array, tans: Float32Array, n: number, len: number}}
 */
export function integrate(fed, straighten, out) {
  // 上限对齐 ribbon 的预分配段数; 超长纸条自动放宽步长而不是越界写入
  const n = Math.min(880, Math.max(2, Math.ceil(fed / DS) + 1))
  const ds = fed / (n - 1)
  const pts = out?.pts?.length >= n * 3 ? out.pts : new Float32Array(n * 3 + 300)
  const tans = out?.tans?.length >= n * 3 ? out.tans : new Float32Array(n * 3 + 300)

  const flat = 1 - straighten
  // 盘卷起点: 拉平时推到纸尖之外, 曲率就整段变成 0(smoothstep 的下界超过了纸长)
  const win = READ_WINDOW + straighten * Math.max(0, fed - READ_WINDOW)
  let theta = 0, y = 0, z = 0, r = COIL_R0

  for (let i = 0; i < n; i++) {
    const d = i * ds
    // 记录当前点。切线用段起点朝向, 与 ribbon 宽度轴严格垂直。
    const sw = Math.sin(d * 0.42) * SWAY_AMP * flat
    pts[i * 3] = sw; pts[i * 3 + 1] = y; pts[i * 3 + 2] = z
    tans[i * 3] = 0; tans[i * 3 + 1] = Math.cos(theta); tans[i * 3 + 2] = -Math.sin(theta)
    if (i === n - 1) break

    // 中点法积分, 二阶精度
    const k = smoothstep(win, win + RAMP, d) / r
    theta += k * ds * 0.5
    y += Math.cos(theta) * ds
    z -= Math.sin(theta) * ds
    theta += k * ds * 0.5
    // 每走一圈, 半径收缩 COIL_GAP
    if (k > 0) r = Math.max(COIL_RMIN, r - COIL_GAP * ds / (2 * Math.PI * r))
  }

  return { pts, tans, n, len: fed }
}
