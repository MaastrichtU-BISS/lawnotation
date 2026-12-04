<template>
    <Breadcrumb v-if="publication" :crumbs="[
        {
            name: 'Published Data',
            link: '/published',
        },
        {
            name: `${publication.task_name}`,
            link: `/published/${publication.id}`,
        },
    ]" />

    <div v-if="publication" class="max-w-screen-lg mx-auto my-6 px-4">
        <!-- Header -->
        <div class="flex flex-wrap items-start justify-between gap-4 mb-6">
            <div>
                <p class="text-xs font-semibold uppercase tracking-wider text-primary-high">Published Data</p>
                <h1 class="mt-1 text-2xl font-bold text-gray-900 break-words">{{ publication.task_name }}</h1>
            </div>
            <div class="flex flex-wrap items-center gap-2">
                <a :href="publication.guidelines_url" target="_blank">
                    <button class="base btn-secondary"><i class="pi pi-book mr-1.5 text-xs"></i>See Guidelines</button>
                </a>
                <a :href="publication.file_url" target="_blank">
                    <button class="base btn-primary"><i class="pi pi-external-link mr-1.5 text-xs"></i>Go to Data</button>
                </a>
                <a v-if="publication.editor_id == user?.id" :href="`/published/${publication.id}/edit`">
                    <button class="base btn-secondary"><i class="pi pi-pencil mr-1.5 text-xs"></i>Edit</button>
                </a>
            </div>
        </div>

        <!-- Counts -->
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-6">
            <div v-for="stat in stats" :key="stat.label"
                class="rounded-lg border border-gray-200 bg-white px-4 py-3 shadow-sm">
                <div class="text-xs font-medium text-gray-500">{{ stat.label }}</div>
                <div class="mt-1 text-2xl font-semibold text-gray-900 tabular-nums">{{ stat.value ?? '–' }}</div>
            </div>
        </div>

        <!-- Metadata -->
        <div class="rounded-lg border border-gray-200 bg-white shadow-sm">
            <div class="border-b border-gray-200 px-6 py-3">
                <h2 class="text-base font-semibold text-gray-900">Metadata</h2>
            </div>
            <dl class="divide-y divide-gray-100">
                <div class="grid gap-1 px-6 py-4 sm:grid-cols-4 sm:gap-4">
                    <dt class="text-sm font-medium text-gray-500">Task Name</dt>
                    <dd class="text-sm text-gray-900 sm:col-span-3 break-words">{{ publication.task_name }}</dd>
                </div>
                <div class="grid gap-1 px-6 py-4 sm:grid-cols-4 sm:gap-4">
                    <dt class="text-sm font-medium text-gray-500">Task Description</dt>
                    <dd class="text-sm leading-relaxed text-gray-900 sm:col-span-3 whitespace-pre-line break-words">{{ publication.task_description }}</dd>
                </div>
                <div class="grid gap-1 px-6 py-4 sm:grid-cols-4 sm:gap-4">
                    <dt class="text-sm font-medium text-gray-500">Labels Name</dt>
                    <dd class="text-sm text-gray-900 sm:col-span-3 break-words">{{ publication.labels_name }}</dd>
                </div>
                <div class="grid gap-1 px-6 py-4 sm:grid-cols-4 sm:gap-4">
                    <dt class="text-sm font-medium text-gray-500">Labels Description</dt>
                    <dd class="text-sm leading-relaxed text-gray-900 sm:col-span-3 whitespace-pre-line break-words">{{ publication.labels_description }}</dd>
                </div>
                <div class="grid gap-1 px-6 py-4 sm:grid-cols-4 sm:gap-4">
                    <dt class="text-sm font-medium text-gray-500">Author</dt>
                    <dd class="text-sm text-gray-900 sm:col-span-3 break-words">{{ publication.author }}</dd>
                </div>
                <div class="grid gap-1 px-6 py-4 sm:grid-cols-4 sm:gap-4">
                    <dt class="text-sm font-medium text-gray-500">Contact</dt>
                    <dd class="text-sm sm:col-span-3 break-all">
                        <a class="base" :href="`mailto:${publication.contact}`">{{ publication.contact }}</a>
                    </dd>
                </div>
            </dl>
        </div>
    </div>
</template>
<script setup lang="ts">
import type { Publication } from "~/types";
import Breadcrumb from "~/components/Breadcrumb.vue";


const { $trpc } = useNuxtApp();
const user = useSupabaseUser();
const route = useRoute();
const publication = ref<Publication>();

const stats = computed(() => publication.value ? [
    { label: "Documents", value: publication.value.documents },
    { label: "Annotators", value: publication.value.annotators },
    { label: "Assignments", value: publication.value.assignments },
    { label: "Annotations", value: publication.value.annotations },
    { label: "Relations", value: publication.value.relations },
] : []);

onMounted(async () => {
    $trpc.publication.findById.query(+route.params.published_id).then((p) => {
        publication.value = p;
    });
});

definePageMeta({
    middleware: [
        "auth",
        async (to) => authorizeClient([["publication", +to.params.published_id]]),
    ],
});
</script>
  