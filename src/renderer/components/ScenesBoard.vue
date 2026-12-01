<script setup lang="ts">
import { petImage } from '../assets/pets/images';
import { sceneBoard } from '../../shared/scenes';

const groups = sceneBoard();
</script>

<template>
  <main class="board">
    <header class="board-head">
      <h1>场景一览</h1>
      <p>本地启动时放在桌宠后面。图从 scenes.json 来，灰格是透明底。</p>
    </header>
    <section v-for="group in groups" :key="group.title" class="board-group">
      <h2>{{ group.title }}</h2>
      <div class="board-grid">
        <article v-for="(card, index) in group.cards" :key="`${card.image}-${index}`" class="board-card">
          <div class="board-photo">
            <img :src="petImage(card.image)" alt="" />
          </div>
          <h3>{{ card.title }}</h3>
          <p class="board-when">{{ card.when }}</p>
          <p v-if="card.speech" class="board-speech">{{ card.speech }}</p>
        </article>
      </div>
    </section>
  </main>
</template>
