
/**
 * 新反馈短信文案配置。
 *
 * 短信正文由阿里云模板承载（模板必须先在控制台审核通过），这里只声明
 * 「模板变量名 → 反馈字段」的映射；换模板文案只改这张表和模板 Code，
 * 发送逻辑一行不用动。环境变量 `XIN_FAN_KUI_DUAN_XIN_MO_BAN_DAI_MA`
 * 可覆盖模板 Code，便于不同环境用不同模板。
 */
export type 反馈短信字段 = '产品名称' | '编号' | '分类' | '提交时间' | '链接';

export interface 新反馈短信模板配置 {
  /** 阿里云通知模板 Code（SMS_ 开头）；只用于日志与自检，真正发送在恋爱吧后端 */
  模板代码: string;
  /** 模板变量名 → 反馈字段 */
  模板变量: Readonly<Record<string, 反馈短信字段>>;
  /** 一条反馈里会进短信的字段长度上限，避免超长参数被阿里云判为非法 */
  字段长度上限: number;
}

export const 新反馈短信模板: 新反馈短信模板配置 = {
  模板代码: (process.env.XIN_FAN_KUI_DUAN_XIN_MO_BAN_DAI_MA ?? '').trim(),
  模板变量: {
    chan_pin: '产品名称',
    bian_hao: '编号',
    fen_lei: '分类',
    lian_jie: '链接',
  },
  字段长度上限: 120,
};

export interface 反馈短信素材 {
  产品名称: string;
  编号: string;
  提交时间: string;
  分类: string;
  正文: string;
  链接: string;
}

/** 按配置把反馈渲染成阿里云模板变量；缺字段就退化成空串，绝不把 undefined 发给阿里云 */
export function 渲染短信模板参数(
  内容: 反馈短信素材,
  配置: 新反馈短信模板配置 = 新反馈短信模板,
): Record<string, string> {
  const 参数: Record<string, string> = {};
  for (const [变量, 字段] of Object.entries(配置.模板变量)) {
    const 原始 = 内容[字段] ?? '';
    const 规整 = String(原始).replace(/\s+/g, ' ').trim();
    参数[变量] = Array.from(规整).slice(0, 配置.字段长度上限).join('');
  }
  return 参数;
}

