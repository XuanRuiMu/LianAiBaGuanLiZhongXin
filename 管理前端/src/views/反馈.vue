<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import {
  反馈产品列表,
  反馈列表,
  反馈详情,
  反馈统计,
  回复反馈,
  修改反馈状态,
  登记反馈产品,
  type 反馈行,
  type 反馈详情行,
  type 反馈产品项,
  type 反馈统计结果,
} from '../api/反馈';
import { 创建前端错误, type 分页信息 } from '../api/请求';
import { 创建请求错误状态, 执行请求 } from '../api/错误展示';
import { 默认每页条数, 默认页码 } from '../配置';
import { 列定义登记, 时间展示文本, 响应行键 } from '../列定义';
import { 反馈状态选项, 反馈状态码清单, 取反馈状态文案 } from '../枚举映射/反馈状态';
import { 反馈文案 } from '../文案/反馈';
import { 通用文案 } from '../文案/通用';
import YeMei from '../components/YeMei.vue';
import FenYeTiao from '../components/FenYeTiao.vue';
import ShuJuBiaoGe from '../components/ShuJuBiaoGe.vue';
import XiaoXiTiao from '../components/XiaoXiTiao.vue';
import QueRenCeng from '../components/QueRenCeng.vue';
import TuBiao from '../components/TuBiao.vue';

const 路由 = useRoute();
const 产品清单 = ref<反馈产品项[]>([]);
const 产品筛选 = ref('');
const 状态筛选 = ref('');
const 关键词 = ref('');
const 开始时间 = ref('');
const 结束时间 = ref('');
const 行列表 = ref<反馈行[]>([]);
const 分页 = ref<分页信息 | undefined>(undefined);
const 加载中 = ref(false);
const 统计 = ref<反馈统计结果 | null>(null);
const 详情 = ref<反馈详情行 | null>(null);
const 详情加载中 = ref(false);
const 回复正文 = ref('');
const 目标状态 = ref('');
const 确认显示 = ref(false);
const 成功提示 = ref('');

const 列表错误状态 = 创建请求错误状态();
const { 当前错误: 列表错误, 作废: 作废列表错误 } = 列表错误状态;
// 统计与产品清单各自独立：同屏并发的请求共用一个错误状态会互相作废批次，加载态永远回不到 false
const 统计错误状态 = 创建请求错误状态();
const 产品错误状态 = 创建请求错误状态();
const 详情错误状态 = 创建请求错误状态();
const { 作废: 作废详情错误 } = 详情错误状态;
const 操作错误状态 = 创建请求错误状态();
const { 作废: 作废操作错误 } = 操作错误状态;

const 状态选项 = computed(() => 反馈状态选项());
const 详情编号 = computed(() => (typeof 详情.value?.[响应行键.编号] === 'string' ? 详情.value[响应行键.编号] : ''));
const 详情产品 = computed(() => (typeof 详情.value?.[响应行键.产品] === 'string' ? 详情.value[响应行键.产品] : ''));
const 详情状态 = computed(() => (typeof 详情.value?.[响应行键.状态] === 'string' ? 详情.value[响应行键.状态] : ''));
const 历史清单 = computed(() => (Array.isArray(详情.value?.历史) ? 详情.value?.历史 ?? [] : []));
const 可回复 = computed(() => 详情状态.value === 'dai_chu_li' || 详情状态.value === 'chu_li_zhong');
const 状态展示 = computed(() => {
  const 名 = 取反馈状态文案(详情状态.value);
  return 可回复.value ? 名 : `${名} · ${反馈文案.不可回复说明}`;
});

function 文本值(值: unknown): string {
  return typeof 值 === 'string' && 值.length > 0 ? 值 : 通用文案.未记录;
}

function 对象文本(值: unknown): string {
  if (值 === null || typeof 值 !== 'object') {
    return 通用文案.未记录;
  }
  const 条目 = Object.entries(值 as Record<string, unknown>).map(([键, 项]) => {
    const 展示 = typeof 项 === 'string' || typeof 项 === 'number' || typeof 项 === 'boolean' ? String(项) : JSON.stringify(项);
    return `${键}：${展示}`;
  });
  return 条目.length > 0 ? 条目.join('；') : 通用文案.未记录;
}

function 动作文本(动作: string): string {
  if (动作 === 'hui_fu') {
    return 反馈文案.动作回复;
  }
  if (动作 === 'gai_zhuang_tai') {
    return 反馈文案.动作改状态;
  }
  return 通用文案.未收录;
}

function 条件参数(): Record<string, string | number | undefined> {
  return {
    chan_pin: 产品筛选.value === '' ? undefined : 产品筛选.value,
    fan_kui_zhuang_tai: 状态筛选.value === '' ? undefined : 状态筛选.value,
    guan_jian_ci: 关键词.value.trim() === '' ? undefined : 关键词.value.trim(),
    kai_shi_shi_jian: 开始时间.value === '' ? undefined : 开始时间.value,
    jie_shu_shi_jian: 结束时间.value === '' ? undefined : 结束时间.value,
  };
}

async function 查询(页码: number = 默认页码): Promise<void> {
  await 执行请求(
    列表错误状态,
    加载中,
    () => 反馈列表({ ...条件参数(), ye_ma: 页码, mei_ye_tiao_shu: 默认每页条数 }),
    (结果) => {
      行列表.value = 结果.行;
      分页.value = 结果.分页;
    },
    () => 查询(页码),
  );
}

async function 刷新统计(): Promise<void> {
  await 执行请求(统计错误状态, undefined, 反馈统计, (结果) => {
    统计.value = 结果;
  }, 刷新统计);
}

async function 打开详情(产品: unknown, 编号: unknown): Promise<void> {
  if (typeof 产品 !== 'string' || typeof 编号 !== 'string') {
    return;
  }
  await 执行请求(
    详情错误状态,
    详情加载中,
    () => 反馈详情(产品, 编号),
    (结果) => {
      详情.value = 结果;
      目标状态.value = typeof 结果[响应行键.状态] === 'string' ? String(结果[响应行键.状态]) : '';
      回复正文.value = typeof 结果[响应行键.回复] === 'string' ? String(结果[响应行键.回复]) : '';
    },
    () => 打开详情(产品, 编号),
  );
}

function 关闭详情(): void {
  详情.value = null;
  回复正文.value = '';
  目标状态.value = '';
  作废详情错误();
}

function 请求发送回复(): void {
  成功提示.value = '';
  操作错误状态.清空();
  if (回复正文.value.trim().length === 0) {
    操作错误状态.清空(创建前端错误(反馈文案.缺少回复));
    return;
  }
  确认显示.value = true;
}

async function 执行回复(): Promise<void> {
  确认显示.value = false;
  const 产品 = 详情产品.value;
  const 编号 = 详情编号.value;
  if (产品 === '' || 编号 === '') {
    return;
  }
  const 内容 = 回复正文.value.trim();
  await 执行请求(
    操作错误状态,
    undefined,
    () => 回复反馈(产品, 编号, 内容),
    async (结果) => {
      成功提示.value = `${反馈文案.回复成功} · ${结果.用户可见 ? 反馈文案.用户可见 : 反馈文案.用户不可见}`;
      await Promise.all([查询(分页.value?.ye_ma ?? 默认页码), 刷新统计(), 打开详情(产品, 编号)]);
    },
    () => 执行回复(),
  );
}

async function 保存状态(): Promise<void> {
  成功提示.value = '';
  const 产品 = 详情产品.value;
  const 编号 = 详情编号.value;
  if (产品 === '' || 编号 === '' || 目标状态.value === '') {
    return;
  }
  await 执行请求(
    操作错误状态,
    undefined,
    () => 修改反馈状态(产品, 编号, 目标状态.value),
    async (结果) => {
      详情.value = 结果;
      目标状态.value = typeof 结果[响应行键.状态] === 'string' ? String(结果[响应行键.状态]) : 目标状态.value;
      成功提示.value = 反馈文案.状态成功;
      await Promise.all([查询(分页.value?.ye_ma ?? 默认页码), 刷新统计()]);
    },
    () => 保存状态(),
  );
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

function 重置筛选(): void {
  产品筛选.value = '';
  状态筛选.value = '';
  关键词.value = '';
  开始时间.value = '';
  结束时间.value = '';
  void 查询(默认页码);
}

function 切换产品(): void {
  void 查询(默认页码);
}

function 切换状态(): void {
  void 查询(默认页码);
}

function 读直达参数(): { 产品: string; 编号: string } | null {
  const 原始 = 路由.query['fan_kui'];
  const 值 = Array.isArray(原始) ? 原始[0] : 原始;
  if (typeof 值 !== 'string' || 值.length === 0) {
    return null;
  }
  const 位置 = 值.indexOf(':');
  if (位置 <= 0 || 位置 === 值.length - 1) {
    return null;
  }
  return { 产品: 值.slice(0, 位置), 编号: 值.slice(位置 + 1) };
}

async function 装载产品(): Promise<void> {
  await 执行请求(产品错误状态, undefined, 反馈产品列表, (清单) => {
    产品清单.value = 清单;
    登记反馈产品(清单);
  }, 装载产品);
}

onMounted(async () => {
  await 装载产品();
  await Promise.all([查询(), 刷新统计()]);
  const 直达 = 读直达参数();
  if (直达 !== null) {
    await 打开详情(直达.产品, 直达.编号);
  }
});

onBeforeUnmount(() => {
  作废列表错误();
  作废详情错误();
  作废操作错误();
  统计错误状态.作废();
  产品错误状态.作废();
});
</script>

<template>
  <section>
    <YeMei
      :biao-ti="反馈文案.标题"
      :shuo-ming="反馈文案.说明"
    />
    <XiaoXiTiao
      xing-tai="cheng-gong"
      :wen-ben="成功提示"
    />
    <XiaoXiTiao
      xing-tai="cuo-wu"
      :错误状态="操作错误状态"
    />
    <div class="汇总">
      <div class="卡片 计数卡">
        <p class="计数题">
          {{ 反馈文案.待处理标题 }}
        </p>
        <p class="计数">
          {{ 统计 === null ? 通用文案.加载中 : 统计.待处理 }}
        </p>
      </div>
      <div class="卡片 计数卡">
        <p class="计数题">
          {{ 反馈文案.总数标题 }}
        </p>
        <p class="计数">
          {{ 统计 === null ? 通用文案.加载中 : 统计.总数 }}
        </p>
      </div>
      <div class="卡片 计数卡">
        <p class="计数题">
          {{ 反馈文案.产品标签 }}
        </p>
        <p class="计数 分布">
          {{ 统计 === null ? 通用文案.加载中 : 统计.按产品.map((项) => `${项.名称} ${项.待处理}/${项.总数}`).join(' / ') }}
        </p>
      </div>
    </div>
    <div class="账簿">
      <label class="字段">
        {{ 反馈文案.产品标签 }}
        <select
          v-model="产品筛选"
          class="选择"
          @change="切换产品"
        >
          <option value="">
            {{ 通用文案.全部 }}
          </option>
          <option
            v-for="项 in 产品清单"
            :key="项.标识"
            :value="项.标识"
          >{{ 项.名称 }}</option>
        </select>
      </label>
      <label class="字段">
        {{ 反馈文案.状态标签 }}
        <select
          v-model="状态筛选"
          class="选择"
          @change="切换状态"
        >
          <option value="">
            {{ 通用文案.全部 }}
          </option>
          <option
            v-for="项 in 状态选项"
            :key="项.值"
            :value="项.值"
          >{{ 项.文案 }}</option>
        </select>
      </label>
      <label class="字段">
        {{ 反馈文案.关键词标签 }}
        <input
          v-model="关键词"
          class="输入"
          maxlength="50"
        >
      </label>
      <label class="字段">
        {{ 反馈文案.开始标签 }}
        <input
          v-model="开始时间"
          class="输入"
          type="datetime-local"
        >
      </label>
      <label class="字段">
        {{ 反馈文案.结束标签 }}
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
      <button
        type="button"
        class="按钮次"
        @click="重置筛选"
      >
        {{ 通用文案.重置 }}
      </button>
    </div>
    <XiaoXiTiao
      xing-tai="jia-zai"
      :xian-shi="加载中"
    />
    <XiaoXiTiao
      xing-tai="cuo-wu"
      :错误状态="列表错误状态"
    />
    <XiaoXiTiao
      xing-tai="cuo-wu"
      :错误状态="统计错误状态"
    />
    <XiaoXiTiao
      xing-tai="cuo-wu"
      :错误状态="产品错误状态"
    />
    <XiaoXiTiao
      xing-tai="cuo-wu"
      :错误状态="详情错误状态"
    />
    <XiaoXiTiao
      xing-tai="kong"
      :xian-shi="列表错误 === null && !加载中 && 行列表.length === 0"
    />
    <ShuJuBiaoGe
      :lie="列定义登记.反馈列表"
      :hang="行列表"
      :hang-jian="响应行键.编号"
    >
      <template #cao-zuo="{ hang }">
        <button
          type="button"
          class="按钮次"
          data-testid="fan-kui-xiang-qing"
          @click="打开详情(hang[响应行键.产品], hang[响应行键.编号])"
        >
          {{ 通用文案.详情 }}
        </button>
      </template>
    </ShuJuBiaoGe>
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
    <Transition name="块">
      <div
        v-if="详情 !== null"
        class="详情遮罩"
        @click.self="关闭详情"
      >
        <aside
          class="详情板"
          role="dialog"
          aria-modal="true"
        >
          <header class="详情头">
            <h3>{{ 反馈文案.详情标题 }}</h3>
            <button
              type="button"
              class="按钮次"
              @click="关闭详情"
            >
              {{ 反馈文案.关闭按钮 }}
            </button>
          </header>
          <XiaoXiTiao
            xing-tai="jia-zai"
            :xian-shi="详情加载中"
          />
          <dl class="详情表">
            <dt>{{ 反馈文案.编号标签 }}</dt>
            <dd>{{ 详情编号 }}</dd>
            <dt>{{ 反馈文案.产品名称标签 }}</dt>
            <dd>{{ 文本值(详情?.[响应行键.产品名称]) }}</dd>
            <dt>{{ 反馈文案.提交人标签 }}</dt>
            <dd>{{ 文本值(详情?.[响应行键.提交人]) }}</dd>
            <dt>{{ 反馈文案.提交时间标签 }}</dt>
            <dd>{{ 时间展示文本(详情?.[响应行键.提交时间]) }}</dd>
            <dt>{{ 反馈文案.分类标签 }}</dt>
            <dd>{{ 文本值(详情?.[响应行键.分类]) }}</dd>
            <dt>{{ 反馈文案.状态标签 }}</dt>
            <dd>{{ 状态展示 }}</dd>
            <dt>{{ 反馈文案.回复时间标签 }}</dt>
            <dd>{{ 时间展示文本(详情?.[响应行键.回复时间]) }}</dd>
          </dl>
          <h4>{{ 反馈文案.回复标签 }}</h4>
          <p class="全文">
            {{ 文本值(详情?.[响应行键.内容]) }}
          </p>
          <h4>{{ 反馈文案.设备标签 }}</h4>
          <p class="全文">
            {{ 对象文本(详情?.[响应行键.设备]) }}
          </p>
          <h4>{{ 反馈文案.附加标签 }}</h4>
          <p class="全文">
            {{ 对象文本(详情?.[响应行键.附加]) }}
          </p>
          <h4>{{ 历史清单.length === 0 ? 反馈文案.历史空 : 反馈文案.历史标签 }}</h4>
          <ul class="历史">
            <li
              v-for="(项, 序号) in 历史清单"
              :key="序号"
            >
              {{ 时间展示文本(项.创建时间) }} · {{ 动作文本(项.动作) }} · {{ 项.目标状态 === null ? 通用文案.未记录 : 取反馈状态文案(项.目标状态) }}
              <span> · {{ 项.回复内容 === null ? '' : 项.回复内容 }}</span>
            </li>
          </ul>
          <h4>{{ 反馈文案.回复标签 }}</h4>
          <textarea
            v-model="回复正文"
            class="输入 回复框"
            maxlength="1000"
            rows="3"
            :disabled="!可回复"
          />
          <div class="详情操作">
            <button
              type="button"
              class="按钮主"
              :disabled="!可回复"
              data-testid="fan-kui-fa-song"
              @click="请求发送回复"
            >
              {{ 反馈文案.回复按钮 }}
            </button>
            <label class="字段 状态域">
              {{ 反馈文案.状态标签 }}
              <select
                v-model="目标状态"
                class="选择"
              >
                <option
                  v-for="码 in 反馈状态码清单"
                  :key="码"
                  :value="码"
                >{{ 取反馈状态文案(码) }}</option>
              </select>
            </label>
            <button
              type="button"
              class="按钮次"
              data-testid="fan-kui-bao-cun-zhuang-tai"
              @click="保存状态"
            >
              {{ 反馈文案.状态按钮 }}
            </button>
          </div>
        </aside>
      </div>
    </Transition>
    <QueRenCeng
      :xian-shi="确认显示"
      :biao-ti="反馈文案.回复确认标题"
      :zheng-wen="反馈文案.回复确认说明"
      :que-ren-wen-ben="反馈文案.回复按钮"
      @que-ren="执行回复"
      @qu-xiao="确认显示 = false"
    />
  </section>
</template>

<style scoped>
.汇总 {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 18px;
}

.计数卡 {
  flex: 1 1 160px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  border-top: 4px solid var(--印);
}

.计数题 {
  margin: 0;
  color: var(--淡墨);
  font-size: 13px;
  letter-spacing: 2px;
}

.计数 {
  margin: 0;
  font-size: 26px;
  font-weight: 900;
  font-family: var(--展示字);
}

.分布 {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 1px;
}

.详情遮罩 {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: flex;
  justify-content: flex-end;
  background: rgb(0 0 0 / 42%);
}

.详情板 {
  width: min(560px, 100%);
  height: 100dvh;
  overflow-y: auto;
  padding: 22px;
  background: var(--面);
  border-left: 3px solid var(--印);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.详情头 {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.详情头 h3 {
  margin: 0;
  font-size: 19px;
  letter-spacing: 3px;
}

.详情表 {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 6px 14px;
  margin: 0;
}

.详情表 dt {
  color: var(--淡墨);
  font-size: 13px;
}

.详情表 dd {
  margin: 0;
  overflow-wrap: anywhere;
}

.全文 {
  margin: 0;
  padding: 10px 12px;
  background: var(--面二);
  border-radius: var(--圆小);
  overflow-wrap: anywhere;
  line-height: 1.6;
}

.历史 {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13px;
  color: var(--淡墨);
}

.回复框 {
  resize: vertical;
  min-height: 76px;
}

.详情操作 {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 10px;
  margin-top: 4px;
}

.状态域 {
  min-width: 150px;
}
</style>
