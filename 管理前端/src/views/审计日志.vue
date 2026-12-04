<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { 审计日志, 审计保留, 导出审计, type 审计导出结果, type 表格行 } from '../api/管理';
import { 创建前端错误, type 分页信息 } from '../api/请求';
import { 创建请求错误状态, 执行请求 } from '../api/错误展示';
import { 默认每页条数, 默认页码 } from '../配置';
import { 单元格文本, 列定义登记, 命名值文本, 表头文本 } from '../列定义';
import { 审计事件选项 } from '../枚举映射/审计事件';
import { 审计分类选项 } from '../枚举映射/审计分类';
import YeMei from '../components/YeMei.vue';
import FenYeTiao from '../components/FenYeTiao.vue';
import ShuJuBiaoGe from '../components/ShuJuBiaoGe.vue';
import XiaoXiTiao from '../components/XiaoXiTiao.vue';
import TuBiao from '../components/TuBiao.vue';
import QueRenCeng from '../components/QueRenCeng.vue';
import { 通用文案 } from '../文案/通用';
import { 账号文案 } from '../文案/账号';
import { 审计文案 } from '../文案/审计';

const 事件类型 = ref('');
const 用户编号 = ref('');
const 类型名 = ref('');
const 开始时间 = ref('');
const 结束时间 = ref('');
const 行列表 = ref<表格行[]>([]);
const 分页 = ref<分页信息 | undefined>(undefined);
const 保留信息 = ref<表格行 | null>(null);
const 加载中 = ref(false);
const 审批单编号 = ref('');
const 导出结果 = ref<审计导出结果 | null>(null);
const 导出中 = ref(false);
const 成功提示 = ref('');
const 待确认动作 = ref<(() => Promise<void>) | null>(null);
const 待确认说明 = ref('');
const 错误状态 = 创建请求错误状态();
const {
  当前错误,
  作废: 作废错误,
} = 错误状态;
const 保留错误状态 = 创建请求错误状态();
const {
  作废: 作废保留错误,
} = 保留错误状态;
const 导出错误状态 = 创建请求错误状态();
const {
  错误闸门: 导出错误闸门,
  清空: 清空导出错误,
  作废: 作废导出错误,
} = 导出错误状态;

async function 查询(页码: number = 默认页码): Promise<void> {
  await 执行请求(
    错误状态,
    加载中,
    () => 审计日志({
      ye_ma: 页码,
      mei_ye_tiao_shu: 默认每页条数,
      shi_jian_lei_xing: 事件类型.value.trim() === '' ? undefined : 事件类型.value.trim(),
      yong_hu_id: 用户编号.value.trim() === '' ? undefined : 用户编号.value.trim(),
      lei_xing: 类型名.value.trim() === '' ? undefined : 类型名.value.trim(),
      kai_shi_shi_jian: 开始时间.value.trim() === '' ? undefined : 开始时间.value.trim(),
      jie_shu_shi_jian: 结束时间.value.trim() === '' ? undefined : 结束时间.value.trim(),
    }),
    (结果) => {
      行列表.value = 结果.行;
      分页.value = 结果.分页;
    },
    () => 查询(页码),
  );
}

async function 查询保留(): Promise<void> {
  await 执行请求(保留错误状态, undefined, 审计保留, (结果) => {
    保留信息.value = 结果;
  }, 查询保留);
}

function 请求二次确认(说明: string, 动作: () => Promise<void>): void {
  待确认说明.value = 说明;
  待确认动作.value = 动作;
}

async function 确认层确认(): Promise<void> {
  const 动作 = 待确认动作.value;
  待确认动作.value = null;
  if (动作) {
    await 动作();
  }
}

function 确认层取消(): void {
  待确认动作.value = null;
}

function 提示导出错误(文本: string): void {
  导出错误闸门.开始();
  清空导出错误(创建前端错误(文本));
}

function 下载导出(结果: 审计导出结果): void {
  const 列 = 列定义登记.审计日志;
  const 表头 = 列.map((项) => 表头文本(项));
  const 行们 = 结果.lie_biao.map((行) => 列.map((项) => 单元格文本(项, 行).replace(/[\t\r\n]+/g, ' ')));
  const 文本 = [
    命名值文本(审计文案.水印标签, 结果.shui_yin),
    命名值文本(审计文案.审批单编号标签, 结果.shen_pi_dan),
    表头.join('\t'),
    ...行们.map((行) => 行.join('\t')),
  ].join('\n');
  const 包 = new Blob([`\ufeff${文本}\n`], { type: 'text/tab-separated-values;charset=utf-8' });
  const 地址 = URL.createObjectURL(包);
  const 链 = document.createElement('a');
  链.href = 地址;
  链.download = `${审计文案.导出标题}-${结果.shen_pi_dan}.tsv`;
  document.body.appendChild(链);
  链.click();
  链.remove();
  URL.revokeObjectURL(地址);
}

async function 提交导出(): Promise<void> {
  const 编号 = 审批单编号.value.trim();
  if (编号 === '') {
    提示导出错误(审计文案.缺少审批单);
    return;
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9\-_]{0,63}$/.test(编号)) {
    提示导出错误(审计文案.审批单无效);
    return;
  }
  成功提示.value = '';
  请求二次确认(审计文案.导出确认说明, async () => {
    await 执行请求(
      导出错误状态,
      导出中,
      () => 导出审计({
        shen_pi_dan: 编号,
        shi_jian_lei_xing: 事件类型.value.trim() === '' ? undefined : 事件类型.value.trim(),
        yong_hu_id: 用户编号.value.trim() === '' ? undefined : 用户编号.value.trim(),
        lei_xing: 类型名.value.trim() === '' ? undefined : 类型名.value.trim(),
        kai_shi_shi_jian: 开始时间.value.trim() === '' ? undefined : 开始时间.value.trim(),
        jie_shu_shi_jian: 结束时间.value.trim() === '' ? undefined : 结束时间.value.trim(),
      }),
      (结果) => {
        导出结果.value = 结果;
        成功提示.value = 审计文案.导出成功;
        下载导出(结果);
      },
      () => 提交导出(),
    );
  });
}

function 上一页(): void {
  const 当前 = 分页.value?.ye_ma ?? 默认页码;
  if (当前 > 1) {
    void 查询(当前 - 1);
  }
}

function 下一页(): void {
  const 当前 = 分页.value?.ye_ma ?? 默认页码;
  void 查询(当前 + 1);
}

onBeforeUnmount(() => {
  作废错误();
  作废保留错误();
  作废导出错误();
});

onMounted(() => {
  void 查询保留();
  void 查询();
});
</script>

<template>
  <section>
    <YeMei :biao-ti="审计文案.标题" />
    <div class="账簿">
      <label class="字段">
        {{ 审计文案.事件类型列 }}
        <select
          v-model="事件类型"
          class="选择"
          data-testid="lv-xuan-shi-jian-lei-xing"
        >
          <option value="">{{ 通用文案.全部 }}</option>
          <option
            v-for="项 in 审计事件选项"
            :key="项.值"
            :value="项.值"
          >{{ 项.文案 }}</option>
        </select>
      </label>
      <label class="字段">
        {{ 账号文案.用户编号 }}
        <input
          v-model="用户编号"
          class="输入"
          maxlength="36"
        >
      </label>
      <label class="字段">
        {{ 审计文案.类型列 }}
        <select
          v-model="类型名"
          class="选择"
          data-testid="lv-xuan-shen-ji-fen-lei"
        >
          <option value="">{{ 通用文案.全部 }}</option>
          <option
            v-for="项 in 审计分类选项"
            :key="项.值"
            :value="项.值"
          >{{ 项.文案 }}</option>
        </select>
      </label>
      <label class="字段">
        {{ 审计文案.开始时间标签 }}
        <input
          v-model="开始时间"
          class="输入"
          type="datetime-local"
        >
      </label>
      <label class="字段">
        {{ 审计文案.结束时间标签 }}
        <input
          v-model="结束时间"
          class="输入"
          type="datetime-local"
        >
      </label>
      <button
        type="button"
        class="按钮主"
        @click="查询()"
      >
        <TuBiao ming-cheng="cha-xun" />
        {{ 通用文案.查询 }}
      </button>
    </div>
    <Transition name="条">
      <p
        v-if="保留信息"
        class="加载条"
      >
        {{ 命名值文本(审计文案.保留标题, 保留信息['zong_shu']) }}
      </p>
    </Transition>
    <XiaoXiTiao
      xing-tai="cuo-wu"
      :错误状态="保留错误状态"
    />
    <h3 class="记录题">
      {{ 审计文案.导出标题 }}
    </h3>
    <div class="账簿">
      <label class="字段">
        {{ 审计文案.审批单编号标签 }}
        <input
          v-model="审批单编号"
          class="输入"
          maxlength="64"
          data-testid="shen-pi-dan-bian-hao"
        >
      </label>
      <button
        type="button"
        class="按钮主"
        data-testid="dao-chu-shen-ji"
        @click="提交导出"
      >
        <TuBiao ming-cheng="cha-xun" />
        {{ 审计文案.导出按钮 }}
      </button>
    </div>
    <XiaoXiTiao
      xing-tai="cheng-gong"
      :wen-ben="成功提示"
    />
    <XiaoXiTiao
      xing-tai="cuo-wu"
      :错误状态="导出错误状态"
    />
    <Transition name="条">
      <p
        v-if="导出结果"
        class="加载条"
        data-testid="dao-chu-shui-yin"
      >
        {{ 命名值文本(审计文案.水印标签, 导出结果.shui_yin) }}
      </p>
    </Transition>
    <XiaoXiTiao
      xing-tai="jia-zai"
      :xian-shi="加载中"
    />
    <XiaoXiTiao
      xing-tai="cuo-wu"
      :错误状态="错误状态"
    />
    <XiaoXiTiao
      xing-tai="kong"
      :xian-shi="当前错误 === null && !加载中 && 行列表.length === 0"
    />
    <ShuJuBiaoGe
      :lie="列定义登记.审计日志"
      :hang="行列表"
    />
    <Transition name="块">
      <FenYeTiao
        v-if="分页"
        :zong-shu="分页.zong_shu"
        :dang-qian-ye="分页.ye_ma"
        :shi-fou-shou-ye="(分页.ye_ma ?? 默认页码) <= 1"
        @shang-ye="上一页"
        @xia-ye="下一页"
      />
    </Transition>
    <QueRenCeng
      :xian-shi="待确认动作 !== null"
      :biao-ti="通用文案.二次确认"
      :zheng-wen="待确认说明"
      wei-xian
      ce-shi-biao-shi="dao-chu-que-ren-ceng"
      @que-ren="确认层确认"
      @qu-xiao="确认层取消"
    />
  </section>
</template>

<style scoped>
.记录题 {
  margin: 0 0 12px;
  font-size: 19px;
  letter-spacing: 3px;
}
</style>
