<script setup lang="ts">
import QRCode from 'qrcode';
import { ref, watchEffect } from 'vue';

const props = withDefaults(
    defineProps<{
        value: string;
        size?: number;
        color?: string;
    }>(),
    { size: 256, color: '#0f172a' },
);

const src = ref<string>('');

watchEffect(async () => {
    src.value = await QRCode.toDataURL(props.value, {
        width: props.size * 2,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: { dark: props.color, light: '#ffffff' },
    });
});
</script>

<template>
    <img
        v-if="src"
        :src="src"
        :width="size"
        :height="size"
        :alt="`Cod QR pentru ${value}`"
        class="rounded-lg bg-white"
    />
</template>
