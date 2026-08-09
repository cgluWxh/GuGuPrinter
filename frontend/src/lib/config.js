// 单位: 1 unit = 1 cm。Y-up。
// 真机参数: 57mm 纸宽 / 48mm 打印宽 / 203dpi -> 384 dot 每行。
export const PAPER_W = 5.7        // 纸宽 cm
export const PRINT_W = 4.8        // 可打印宽 cm
export const PRINT_PX = 384       // 每行点数
export const PX_PER_CM = PRINT_PX / PRINT_W   // 80 px/cm
export const MARGIN_PX = Math.round((PAPER_W - PRINT_W) / 2 * PX_PER_CM)  // 36
export const CANVAS_W = PRINT_PX + MARGIN_PX * 2               // 456

export const LINE_PX = 40         // 行高
export const FONT_PX = 34
export const PAD_TOP_PX = 52       // 多留 0.3cm，避免墙上图钉遮住首行文字
export const PAD_BOT_PX = 42       // 比原稿多露出 0.1cm（8px）纸尾
export const DASH_PX = 22         // 顶部锯齿撕口留白

// 卷曲形状: 直着出来一段(阅读窗口) -> 朝后盘卷, 不设转角上限, 纸越长卷得越多。
// 半径每圈向内收 COIL_GAP, 所以能一直卷下去而不自相交。
export const READ_WINDOW = 10.0    // 出纸口上方这段保持笔直, 是阅读窗口 (cm)
export const RAMP = 3.0           // 曲率爬升段长度 (cm), 短一点纸一出窗口就开始卷
export const COIL_R0 = 1.7        // 起始卷曲半径 (cm)。小卷才卷得多; 真机纸卷芯也就这么细
export const COIL_GAP = 0.18      // 每圈向内收缩量, 防自相交 (cm)
// 最小半径。下限由 DS 的角分辨率定死: 每步转角 DS/RMIN 超过 ~15° 就能看出棱角,
// 0.8 配 DS=0.2 正好 14°。半径撞到这个值之后就锁死, 后面每圈叠在上一圈原位 ——
// 发生在纸长 ~48cm(约 96 行)之后, 正常输入到不了。要再往后就得同时减小 DS,
// 而 DS 一小段数就顶到 ribbon 预分配的 880 段。
export const COIL_RMIN = 0.8
export const SWAY_AMP = 0.3       // 侧向摆动幅度 (cm)

export const DS = 0.20            // 中心线采样步长 (cm)。卷得紧了要更密才不出棱角
export const STEP_MM = .4        // 步进电机每步送纸量 (mm, 视觉夸张过)
export const STEPS_PER_SEC = 26

// 打印机基准位置 / 出纸口相对打印机中心的偏移。实际位置由双模式场景控制器更新。
// 纸从机身顶部向上吐。向上送纸时前缘在顶端,
// 印出来的字方向就是正的 —— 真机咕咕机也是从上边出纸。
export const PRINTER_POS = [-13, -8.5, 6.0]
export const PRINTER_SIZE = [12, 7, 9.5]
export const SLOT_OFFSET = [0, 3.5, 2.5]
// 出纸口世界坐标。以后换成 Blender 模型时改成读取名为 PaperSlot 的空节点。
export const SLOT_WORLD = [
  PRINTER_POS[0] + SLOT_OFFSET[0],
  PRINTER_POS[1] + SLOT_OFFSET[1],
  PRINTER_POS[2] + SLOT_OFFSET[2],
]

// 正视取景: 相机只在 z 上, 距离取「装满 FRAME_W」和「装满 FRAME_H」里更远的那个,
// 所以任何宽高比下内容都完整可见 —— 宽屏富余在左右, 方屏富余在上下。
export const FRAME_W = 40.2       // 期望横向视野 (cm)
export const FRAME_H = 23.4       // 期望竖向视野 (cm)
export const LOOK_AT = [-4, -2.6, 4]
