<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { 账号详情, 解密手机号, type 表格行 } from '../api/管理';
import { 创建前端错误 } from '../api/请求';
import { 创建请求错误状态, 执行请求 } from '../api/错误展示';
import { 取管理角色文案, 取管理角色色调 } from '../枚举映射/管理角色';
import { 单元格文本, 单元格色调, 列定义登记, 取列映射, 响应行键, 表头文本, 渲染为徽标 } from '../列定义';
import YeMei from '../components/YeMei.vue';
import XiaoXiTiao from '../components/XiaoXiTiao.vue';
import TuBiao from '../components/TuBiao.vue';
import QueRenCeng from '../components/QueRenCeng.vue';
import { 通用文案 } from '../文案/通用';
import { 账号文案 } from '../文案/账号';
import { 使用登录仓库 } from '../stores/登录';

const 当前路由 = useRoute();
const 路由器 = useRouter();
const 登录仓库 = 使用登录仓库();
const 详情 = ref<表格行 | null>(null);
const 加载中 = ref(false);
const 成功提示 = ref('');
const 待确认动作 = ref<(() => Promise<void>) | null>(null);
const 待确认说明 = ref('');
const 错误状态 = 创建请求错误状态();
const {
  错误闸门,
  清空: 清空错误,
  作废: 作废错误,
} = 错误状态;

const 详情行 = computed<表格行>(() => 详情.value ?? {});
const 概览列 = 取列映射('账号概览');

async function 查询(): Promise<void> {
  错误闸门.开始();
  const 用户编号 = 当前路由.params.yongHuId;
  if (typeof 用户编号 !== 'string' || 用户编号.length === 0) {
    清空错误(创建前端错误(通用文案.请求失败));
    return;
  }
  await 执行请求(错误状态, 加载中, () => 账号详情(用户编号), (结果) => {
    详情.value = 结果;
  }, 查询);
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

async function 请求解密(): Promise<void> {
  const 用户编号 = 当前路由.params.yongHuId;
  if (typeof 用户编号 !== 'string' || 用户编号.length === 0) {
    return;
  }
  成功提示.value = '';
  请求二次确认(账号文案.解密确认说明, async () => {
    await 执行请求(错误状态, 加载中, () => 解密手机号(用户编号), (结果) => {
      详情.value = 结果;
      成功提示.value = 账号文案.解密成功;
    }, 请求解密);
  });
}

function 返回(): void {
  void 路由器.push('/zhang-hao');
}

watch(
  () => 当前路由.params.yongHuId,
  () => {
    详情.value = null;
    void 查询();
  },
);

onBeforeUnmount(() => {
  作废错误();
});

onMounted(() => {
  void 查询();
});
</script>

<template>
  <section>
    <YeMei :biao-ti="账号文案.详情标题" />
    <XiaoXiTiao
      xing-tai="jia-zai"
      :xian-shi="加载中"
    />
    <XiaoXiTiao
      xing-tai="cuo-wu"
      :错误状态="错误状态"
    />
    <XiaoXiTiao
      xing-tai="cheng-gong"
      :wen-ben="成功提示"
    />
    <Transition name="块">
      <div
        v-if="详情"
        class="双栏 反"
      >
        <div class="卡片 人物卡">
          <h3 class="人物名">
            {{ 单元格文本(概览列.昵称, 详情行) }}
          </h3>
          <p class="人物号">
            {{ 单元格文本(概览列.用户名, 详情行) }}
          </p>
          <span
            class="徽标"
            :class="取管理角色色调(详情[响应行键.角色])"
            data-testid="jiao-se-hui"
          >{{ 取管理角色文案(详情[响应行键.角色]) }}</span>
        </div>
        <dl class="卷宗">
          <div
            v-for="项 in 列定义登记.账号详情"
            :key="String(项.数据键)"
          >
            <dt>{{ 表头文本(项) }}</dt>
            <dd>
              <span
                v-if="渲染为徽标(项)"
                class="徽标"
                :class="单元格色调(项, 详情行)"
              >{{ 单元格文本(项, 详情行) }}</span>
              <template v-else>
                {{ 单元格文本(项, 详情行) }}
              </template>
            </dd>
          </div>
        </dl>
      </div>
    </Transition>
    <button
      v-if="登录仓库.可高危"
      type="button"
      class="按钮次"
      data-testid="jie-mi-shou-ji-hao"
      @click="请求解密"
    >
      {{ 账号文案.解密手机号按钮 }}
    </button>
    <button
      type="button"
      class="按钮次"
      @click="返回"
    >
      <TuBiao ming-cheng="fan-hui" />
      {{ 通用文案.返回 }}
    </button>
    <QueRenCeng
      :xian-shi="待确认动作 !== null"
      :biao-ti="通用文案.二次确认"
      :zheng-wen="待确认说明"
      wei-xian
      ce-shi-biao-shi="jie-mi-que-ren-ceng"
      @que-ren="确认层确认"
      @qu-xiao="确认层取消"
    />
  </section>
</template>

<style scoped>
.人物卡 {
  text-align: center;
  border-top: 6px solid var(--印);
}

.人物名 {
  margin: 0;
  font-size: 24px;
  letter-spacing: 2px;
}

.人物号 {
  margin: 4px 0 12px;
  color: var(--淡墨);
  font-size: 13px;
  overflow-wrap: anywhere;
}
</style>
