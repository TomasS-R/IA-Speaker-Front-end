'use client';

import { useRef, useEffect, useState, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { AudioProcessor } from '@/lib/audio-processor';

interface ParticleSphereProps {
  audioProcessor: AudioProcessor | null;
  isMicrophoneActive: boolean;
}

function ParticleSphere({ audioProcessor, isMicrophoneActive }: ParticleSphereProps) {
  const pointsRef = useRef<THREE.Points>(null);
  const particleCount = 5000;
  const baseRadiusInactive = 1; // Smaller radius when microphone is off
  const baseRadiusActive = 3; // Larger radius when microphone is on
  const timeRef = useRef(0);
  const currentRadiusRef = useRef(baseRadiusInactive); // Current interpolated radius

  // Store original positions on sphere surface in spherical coordinates
  const originalPositionsRef = useRef<Float32Array | null>(null);
  const sphericalCoordsRef = useRef<{theta: number; phi: number}[]>([]);

  const [positions, colors] = useMemo(() => {
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const sphericalCoords: {theta: number; phi: number}[] = [];

    // Distribute particles evenly on sphere surface using Fibonacci sphere algorithm
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let i = 0; i < particleCount; i++) {
      const y = 1 - (i / (particleCount - 1)) * 2;
      const radiusAtY = Math.sqrt(1 - y * y);
      const theta = goldenAngle * i;

      const x = Math.cos(theta) * radiusAtY;
      const z = Math.sin(theta) * radiusAtY;

      // Store spherical coordinates for angular movement
      const phi = Math.acos(y);
      sphericalCoords.push({ theta: theta % (Math.PI * 2), phi });

      // Position on sphere surface (using inactive radius as initial state)
      positions[i * 3] = x * baseRadiusInactive;
      positions[i * 3 + 1] = y * baseRadiusInactive;
      positions[i * 3 + 2] = z * baseRadiusInactive;

      // Color gradient based on position
      const color = new THREE.Color();
      // Map y position to hue (cyan to magenta to amber)
      const t = (y + 1) / 2;
      if (t < 0.33) {
        color.setHSL(0.5, 0.8, 0.6); // Cyan
      } else if (t < 0.66) {
        color.setHSL(0.83, 0.8, 0.6); // Magenta
      } else {
        color.setHSL(0.12, 0.8, 0.6); // Amber
      }
      
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }

    originalPositionsRef.current = new Float32Array(positions);
    sphericalCoordsRef.current = sphericalCoords;
    return [positions, colors];
  }, []);

  useFrame(() => {
    if (!pointsRef.current || !originalPositionsRef.current) return;

    // Smooth scale interpolation based on microphone state
    const targetRadius = isMicrophoneActive ? baseRadiusActive : baseRadiusInactive;
    const lerpSpeed = 0.05; // Smooth transition speed
    currentRadiusRef.current += (targetRadius - currentRadiusRef.current) * lerpSpeed;

    // Always apply gentle idle rotation
    if (!isMicrophoneActive || !audioProcessor) {
      // Idle state: subtle continuous rotation
      pointsRef.current.rotation.y += 0.002;
      pointsRef.current.rotation.x = Math.sin(Date.now() * 0.0005) * 0.05;
      
      // Update sphere scale even when inactive
      const geometry = pointsRef.current.geometry;
      const positionAttribute = geometry.attributes.position;
      
      for (let i = 0; i < particleCount; i++) {
        const origCoords = sphericalCoordsRef.current[i];
        if (!origCoords) continue;
        
        const x = currentRadiusRef.current * Math.sin(origCoords.phi) * Math.cos(origCoords.theta);
        const y = currentRadiusRef.current * Math.cos(origCoords.phi);
        const z = currentRadiusRef.current * Math.sin(origCoords.phi) * Math.sin(origCoords.theta);
        
        positionAttribute.setXYZ(i, x, y, z);
      }
      
      positionAttribute.needsUpdate = true;
      return;
    }

    timeRef.current += 0.01;

    // Get frequency data
    const frequencyData = audioProcessor.getFrequencyData();
    const volume = audioProcessor.getAverageVolume();

    if (!frequencyData) return;

    const geometry = pointsRef.current.geometry;
    const positionAttribute = geometry.attributes.position;
    
    // Update each particle position based on audio
    for (let i = 0; i < particleCount; i++) {
      const i3 = i * 3;
      
      // Get original spherical coordinates
      const origCoords = sphericalCoordsRef.current[i];
      if (!origCoords) continue;
      
      // Use average frequency across spectrum for more uniform movement
      let avgFrequency = 0;
      for (let j = 0; j < frequencyData.length; j++) {
        avgFrequency += frequencyData[j];
      }
      avgFrequency = avgFrequency / frequencyData.length / 255; // Normalize to 0-1
      
      // Boost audio signal and combine with volume
      const audioSignal = Math.max(avgFrequency, volume) * 2; // Amplify the signal
      
      // Add angular displacement with increased sensitivity
      const angularSpeed = audioSignal * 0.4;
      const thetaOffset = Math.sin(timeRef.current * 1.5 + i * 0.01) * angularSpeed;
      const phiOffset = Math.cos(timeRef.current * 1.2 + i * 0.015) * angularSpeed * 0.4;
      
      const newTheta = origCoords.theta + thetaOffset;
      const newPhi = Math.max(0.1, Math.min(Math.PI - 0.1, origCoords.phi + phiOffset));
      
      // Calculate radial displacement with increased sensitivity
      const radialDisplacement = audioSignal * 1.2;
      const wave = Math.sin(timeRef.current * 2) * 0.15;
      const totalRadius = currentRadiusRef.current + radialDisplacement + wave;
      
      // Convert spherical to cartesian with angular movement
      const x = totalRadius * Math.sin(newPhi) * Math.cos(newTheta);
      const y = totalRadius * Math.cos(newPhi);
      const z = totalRadius * Math.sin(newPhi) * Math.sin(newTheta);
      
      positionAttribute.setXYZ(i, x, y, z);
    }
    
    positionAttribute.needsUpdate = true;
    
    // Active state: faster rotation with audio-reactive movement
    pointsRef.current.rotation.y += 0.003;
    pointsRef.current.rotation.x = Math.sin(timeRef.current * 0.2) * 0.1;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={particleCount}
          array={positions}
          itemSize={3}
          args={[positions, 3]}
        />
        <bufferAttribute
          attach="attributes-color"
          count={particleCount}
          array={colors}
          itemSize={3}
          args={[colors, 3]}
        />
      </bufferGeometry>
      <pointsMaterial
        size={0.04}
        vertexColors
        transparent
        opacity={0.8}
        blending={THREE.AdditiveBlending}
        sizeAttenuation
      />
    </points>
  );
}

interface TranscriptionData {
  finalTranscripts: Array<{ speaker: string; text: string }>;
  partialTranscript: string;
}

interface ChatMessage {
  user: string;
  ai: string;
  timestamp: number;
}

type SessionStatus = 'inactive' | 'active' | 'paused' | 'finalized';

export function AudioVisualizer() {
  const [audioProcessor, setAudioProcessor] = useState<AudioProcessor | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [transcription, setTranscription] = useState<TranscriptionData>({
    finalTranscripts: [],
    partialTranscript: ''
  });
  const [showModal, setShowModal] = useState(false);
  const [isMicrophoneActive, setIsMicrophoneActive] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  
  // Session management states
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionStatus, setSessionStatus] = useState<SessionStatus>('inactive');
  
  // Chat states
  const [showChat, setShowChat] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [isChatLoading, setIsChatLoading] = useState(false);
  
  const wsRef = useRef<WebSocket | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const retryCountRef = useRef(0);
  const maxRetries = 3;
  const isMicActiveRef = useRef(false);
  
  const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

  // Session management functions
  const pauseSession = async () => {
    if (!sessionId) return;
    
    try {
      setIsProcessing(true);
      const response = await fetch(`${API_BASE_URL}/api/v1/session/pause`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId })
      });
      
      if (response.ok) {
        const data = await response.json();
        setSessionStatus('paused');
        console.log('[SESSION] Sesión pausada exitosamente:', data);
      } else {
        const errorData = await response.json();
        setError(`Error al pausar sesión: ${errorData.error}`);
      }
    } catch (err) {
      console.error('[SESSION] Error al pausar:', err);
      setError('Error de conexión al pausar sesión');
    } finally {
      setIsProcessing(false);
    }
  };

  const resumeSession = async () => {
    if (!sessionId) return;
    
    try {
      setIsProcessing(true);
      const response = await fetch(`${API_BASE_URL}/api/v1/session/resume`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId })
      });
      
      if (response.ok) {
        const data = await response.json();
        setSessionStatus('active');
        console.log('[SESSION] Sesión reanudada exitosamente:', data);
      } else {
        const errorData = await response.json();
        setError(`Error al reanudar sesión: ${errorData.error}`);
      }
    } catch (err) {
      console.error('[SESSION] Error al reanudar:', err);
      setError('Error de conexión al reanudar sesión');
    } finally {
      setIsProcessing(false);
    }
  };

  const finalizeSession = async () => {
    if (!sessionId) {
      console.error('[SESSION] No hay sessionId para finalizar');
      return;
    }
    
    try {
      setIsProcessing(true);
      console.log('[SESSION] Finalizando sesión:', sessionId);
      
      const response = await fetch(`${API_BASE_URL}/api/v1/session/finalize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId })
      });
      
      console.log('[SESSION] Respuesta de finalización - Status:', response.status);
      const data = await response.json();
      console.log('[SESSION] Datos de respuesta:', data);
      
      if (response.ok) {
        // Limpiar COMPLETAMENTE el estado local
        setSessionStatus('inactive');  // Cambiar a inactive en lugar de finalized
        setSessionId(null);
        setTranscription({ finalTranscripts: [], partialTranscript: '' });
        setChatHistory([]);
        setError(null);
        
        console.log('[SESSION] Estado local limpiado completamente');
        
        // Show success message with duration if available
        const duration = data.statistics?.duration || 'N/A';
        alert(`Sesión finalizada exitosamente\nDuración: ${duration}\n\nPuedes iniciar una nueva sesión ahora.`);
      } else {
        console.error('[SESSION] Error en respuesta:', data);
        setError(`Error al finalizar sesión: ${data.error || data.message}`);
      }
    } catch (err) {
      console.error('[SESSION] Error al finalizar:', err);
      setError('Error de conexión al finalizar sesión');
    } finally {
      setIsProcessing(false);
    }
  };

  // Chat functionality
  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!chatInput.trim() || !sessionId || isChatLoading) return;
    
    const userMessage = chatInput.trim();
    setChatInput('');
    setIsChatLoading(true);
    
    try {
      console.log('[CHAT] Enviando solicitud a:', `${API_BASE_URL}/api/v1/chat`);
      console.log('[CHAT] Datos de solicitud:', { sessionId, question: userMessage });

      const response = await fetch(`${API_BASE_URL}/api/v1/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          question: userMessage
        })
      });
      
      console.log('[CHAT] Respuesta recibida. Estado:', response.status);

      const data = await response.json();
      console.log('[CHAT] Datos completos recibidos:', data);

      if (response.ok) {
        // ONLY use 'response', removed fallback to 'answer'
        if (data.response === undefined) {
          console.error('[CHAT] Error: Respuesta es undefined');
          setError('No se pudo obtener una respuesta de la IA');
        } else {
          setChatHistory(prev => [...prev, {
            user: userMessage,
            ai: data.response,  // ONLY use 'response'
            timestamp: Date.now()
          }]);
          console.log('[CHAT] Respuesta final:', data.response);
        }
      } else {
        setError(`Error en chat: ${data.error || 'Error desconocido'}`);
      }
    } catch (err) {
      console.error('[CHAT] Error completo:', err);
      setError('Error de conexión en chat');
    } finally {
      setIsChatLoading(false);
    }
  };

  const handleStart = async () => {
    try {
      const processor = new AudioProcessor();
      await processor.initialize();
      setAudioProcessor(processor);
      setIsInitialized(true);
      setError(null);
    } catch (err) {
      setError('Failed to access microphone. Please grant permission and try again.');
      console.error('[v0] Audio initialization error:', err);
    }
  };

  const handleMicrophoneToggle = async () => {
    // Prevenir múltiples clics simultáneos
    if (isProcessing) {
      console.log('[WARN] Operación ya en progreso, ignorando clic');
      return;
    }

    setIsProcessing(true);
    setError(null);

    if (isMicrophoneActive) {
      // Detener micrófono y desconectar WebSocket
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      if (processorRef.current) {
        processorRef.current.disconnect();
        processorRef.current = null;
      }
      if (sourceRef.current) {
        sourceRef.current.disconnect();
        sourceRef.current = null;
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
        audioContextRef.current = null;
      }
      if (audioStreamRef.current) {
        audioStreamRef.current.getTracks().forEach(track => track.stop());
        audioStreamRef.current = null;
      }
      isMicActiveRef.current = false;
      setIsMicrophoneActive(false);
      retryCountRef.current = 0;
      
      // Pause session when microphone is stopped
      if (sessionId && sessionStatus === 'active') {
        pauseSession();
      } else {
        setIsProcessing(false);
      }
      
      // Don't clear transcription - preserve it for user review
      // Only clear the partial transcript (in-progress text)
      setTranscription(prev => ({
        ...prev,
        partialTranscript: ''
      }));
    } else {
      // Iniciar micrófono y conectar al WebSocket
      try {
        console.log('[INFO] Iniciando conexión WebSocket... (intento', retryCountRef.current + 1, 'de', maxRetries + 1, ')');
        
        // Verificar permisos de micrófono antes de continuar
        if (navigator.permissions && navigator.permissions.query) {
          try {
            const permissionStatus = await navigator.permissions.query({ name: 'microphone' as PermissionName });
            if (permissionStatus.state === 'denied') {
              throw new Error('Permisos de micrófono denegados. Por favor, habilítalos en la configuración del navegador.');
            }
          } catch (permErr) {
            console.warn('No se pudo verificar permisos:', permErr);
            // Continuar de todos modos, algunos navegadores no soportan esta API
          }
        }
        
        // Conectar al WebSocket para transcripción
        const ws = new WebSocket('ws://localhost:8080');
        wsRef.current = ws;

        // Timeout para la conexión WebSocket
        const connectionTimeout = setTimeout(() => {
          if (ws.readyState !== WebSocket.OPEN) {
            console.error('[ERROR] Timeout de conexión WebSocket');
            ws.close();
            throw new Error('Timeout al conectar con el servidor de transcripción');
          }
        }, 5000);

        ws.onopen = async () => {
          clearTimeout(connectionTimeout);
          console.log('[SUCCESS] WebSocket conectado exitosamente');
          retryCountRef.current = 0; // Reset retry counter on success
          
          try {
            console.log('[INFO] Solicitando acceso al micrófono...');
            
            // Iniciar captura de audio
            const stream = await navigator.mediaDevices.getUserMedia({ 
              audio: true
            });
            audioStreamRef.current = stream;
            console.log('[SUCCESS] Micrófono accedido');

            // Crear AudioContext con la misma frecuencia que espera el backend
            const audioContext = new AudioContext({ sampleRate: 16000 });
            audioContextRef.current = audioContext;

            const source = audioContext.createMediaStreamSource(stream);
            sourceRef.current = source;

            // Crear procesador de audio
            const processor = audioContext.createScriptProcessor(4096, 1, 1);
            processorRef.current = processor;

            source.connect(processor);
            processor.connect(audioContext.destination);

            processor.onaudioprocess = (e) => {
              if (!isMicActiveRef.current || ws.readyState !== WebSocket.OPEN) return;

              const input = e.inputBuffer.getChannelData(0);
              const buffer = new ArrayBuffer(input.length * 2);
              const view = new DataView(buffer);

              let offset = 0;
              for (let i = 0; i < input.length; i++, offset += 2) {
                let s = Math.max(-1, Math.min(1, input[i]));
                view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
              }

              console.log('[AUDIO] Enviando chunk de audio al backend - tamaño:', buffer.byteLength, 'bytes');
              ws.send(buffer);
            };

            console.log('[INFO] Audio processor configurado');
            
            // Activar micrófono y desbloquear UI
            isMicActiveRef.current = true;
            setIsMicrophoneActive(true);
            setIsProcessing(false);
            console.log('[SUCCESS] Sistema listo - comenzando captura de audio');
            
          } catch (audioErr) {
            console.error('[ERROR] Error al configurar audio:', audioErr);
            const errorMessage = audioErr instanceof Error ? audioErr.message : 'Error desconocido';
            
            if (errorMessage.includes('Permission') || errorMessage.includes('NotAllowedError')) {
              setError('Acceso al micrófono bloqueado. Por favor, permite el acceso.');
            } else if (errorMessage.includes('NotFoundError')) {
              setError('No se encontró ningún micrófono.');
            } else {
              setError(`Error de audio: ${errorMessage}`);
            }
            
            // Cerrar WebSocket si falla el audio
            ws.close();
            setIsMicrophoneActive(false);
            setIsProcessing(false);
          }
        };

        ws.onmessage = (event) => {
          console.log('[WS] Mensaje raw recibido:', event.data);
          
          try {
            const data = JSON.parse(event.data);
            console.log('[DATA] Datos parseados:', {
              type: data.type,
              text: data.text,
              speaker: data.speaker,
              fullData: data
            });
            
            // CRITICAL: Handle session_created message from backend
            if (data.type === 'session_created' || data.type === 'session_resumed') {
              console.log('[SESSION] Sesión recibida del backend:', data.sessionId);
              setSessionId(data.sessionId);
              setSessionStatus('active');
              console.log('[SESSION] Estado actualizado - sessionId:', data.sessionId, 'status: active');
            } else if (data.type === 'partial_transcription') {
              console.log('[TRANSCRIPTION] Actualizando transcripción parcial:', data.text);
              setTranscription(prev => {
                const newState = {
                  ...prev,
                  partialTranscript: data.text
                };
                console.log('[STATE] Nuevo estado (parcial):', newState);
                return newState;
              });
            } else if (data.type === 'transcription') {
              console.log('[TRANSCRIPTION] Transcripción final recibida:', data.text);
              setTranscription(prev => {
                const newState = {
                  finalTranscripts: [
                    ...prev.finalTranscripts,
                    { speaker: data.speaker || 'Speaker', text: data.text }
                  ],
                  partialTranscript: ''
                };
                console.log('[STATE] Nuevo estado (final):', newState);
                return newState;
              });
            } else {
              console.warn('[WARN] Tipo de mensaje desconocido:', data.type);
            }
          } catch (err) {
            console.error('[ERROR] Error procesando mensaje WebSocket:', err);
            console.error('Datos recibidos:', event.data);
          }
        };

        ws.onerror = (error) => {
          clearTimeout(connectionTimeout);
          console.error('[ERROR] Error en WebSocket:', error);
          
          // Intentar reconexión automática
          if (retryCountRef.current < maxRetries) {
            retryCountRef.current++;
            setError(`Reintentando conexión... (${retryCountRef.current}/${maxRetries})`);
            setTimeout(() => {
              if (!isMicrophoneActive) {
                handleMicrophoneToggle();
              }
            }, 2000);
          } else {
            setError('Error de conexión con el servidor. Verifica que el servidor esté ejecutándose en localhost:8080');
            setIsMicrophoneActive(false);
            setIsProcessing(false);
          }
        };

        ws.onclose = () => {
          console.log('[INFO] WebSocket desconectado');
          if (isMicrophoneActive) {
            setIsMicrophoneActive(false);
            setIsProcessing(false);
          }
        };

        // La configuración de audio ahora se maneja en ws.onopen

      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Error desconocido';
        console.error('[ERROR] Error al iniciar micrófono:', err);
        
        // Errores específicos con mensajes claros
        if (errorMessage.includes('Permission')) {
          setError('Permisos de micrófono denegados. Por favor, habilítalos en la configuración del navegador.');
        } else if (errorMessage.includes('NotFoundError')) {
          setError('No se encontró ningún micrófono. Verifica que tu dispositivo tenga un micrófono conectado.');
        } else if (errorMessage.includes('NotAllowedError')) {
          setError('Acceso al micrófono bloqueado. Haz clic en el ícono del candado en la barra de direcciones y permite el acceso.');
        } else if (errorMessage.includes('Timeout')) {
          setError('No se pudo conectar al servidor. Verifica que esté ejecutándose en localhost:8080');
        } else {
          setError(`Error: ${errorMessage}`);
        }
        
        setIsMicrophoneActive(false);
        setIsProcessing(false);
        retryCountRef.current = 0;
      }
    }
  };

  useEffect(() => {
    return () => {
      if (audioProcessor) {
        audioProcessor.dispose();
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
      if (processorRef.current) {
        processorRef.current.disconnect();
      }
      if (sourceRef.current) {
        sourceRef.current.disconnect();
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
      if (audioStreamRef.current) {
        audioStreamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, [audioProcessor]);

  return (
    <div className="relative w-full h-screen bg-background">
      {!isInitialized ? (
        <div className="absolute inset-0 flex items-center justify-center z-10">
          <div className="text-center space-y-6">
            <div className="space-y-2">
              <h1 className="text-5xl font-bold text-foreground tracking-tight">
                Speaker AI
              </h1>
              <p className="text-muted-foreground text-lg">
                {'Experience in events and conferences with AI'}
              </p>
            </div>
            
            {error && (
              <div className="text-destructive text-sm bg-destructive/10 px-4 py-2 rounded-lg max-w-md mx-auto">
                {error}
              </div>
            )}
            
            <button
              onClick={handleStart}
              className="px-8 py-4 bg-primary text-primary-foreground rounded-lg font-medium text-lg hover:opacity-90 transition-opacity"
            >
              Start Visualization
            </button>
            
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              {'Click to enable microphone access. Your audio is processed locally and never recorded or transmitted.'}
            </p>
          </div>
        </div>
      ) : (
        <>
          <Canvas
            camera={{ position: [0, 0, 8], fov: 60 }}
            gl={{ antialias: true, alpha: true }}
          >
            <color attach="background" args={['#0a0a0a']} />
            
            {/* Lighting */}
            <ambientLight intensity={0.5} />
            <pointLight position={[10, 10, 10]} intensity={1} />
            <pointLight position={[-10, -10, -10]} intensity={0.5} color="#00d9ff" />
            
            {/* Particle Sphere Visualization */}
            <ParticleSphere audioProcessor={audioProcessor} isMicrophoneActive={isMicrophoneActive} />
            
            {/* Controls */}
            <OrbitControls 
              enableZoom={false}
              enablePan={false}
              minDistance={8}
              maxDistance={8}
              autoRotate={false}
            />
          </Canvas>

          {/* Control Buttons */}
          <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-10 flex gap-3">
            {/* Microphone toggle button */}
            <button
              onClick={handleMicrophoneToggle}
              disabled={isProcessing || sessionStatus === 'finalized'}
              className={`backdrop-blur-sm px-6 py-3 rounded-lg border font-medium transition-all duration-300 shadow-lg ${
                isProcessing || sessionStatus === 'finalized'
                  ? 'bg-muted/90 text-muted-foreground border-muted/50 cursor-not-allowed opacity-70'
                  : isMicrophoneActive
                  ? 'bg-amber-500/90 hover:bg-amber-500 text-white border-amber-500/50 cursor-pointer'
                  : 'bg-primary/90 hover:bg-primary text-primary-foreground border-primary/50 cursor-pointer'
              }`}
            >
              <span className="flex items-center gap-2">
                {isProcessing ? (
                  <svg className="w-5 h-5 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                ) : (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    {isMicrophoneActive ? (
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    ) : (
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                    )}
                  </svg>
                )}
                {isProcessing ? 'Conectando...' : isMicrophoneActive ? 'Pausar' : 'Iniciar'}
              </span>
            </button>

            {/* Session resume button (only when paused) */}
            {sessionStatus === 'paused' && !isMicrophoneActive && (
              <button
                onClick={resumeSession}
                disabled={isProcessing}
                className="backdrop-blur-sm px-6 py-3 rounded-lg border font-medium transition-all duration-300 shadow-lg bg-green-500/90 hover:bg-green-500 text-white border-green-500/50"
              >
                <span className="flex items-center gap-2">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  Reanudar
                </span>
              </button>
            )}

            {/* Finalize session button - Only show when there are transcriptions AND session is not inactive */}
            {sessionId && sessionStatus !== 'inactive' && sessionStatus !== 'finalized' && transcription.finalTranscripts.length > 0 && (
              <button
                onClick={finalizeSession}
                disabled={isProcessing || isMicrophoneActive}
                className="backdrop-blur-sm px-6 py-3 rounded-lg border font-medium transition-all duration-300 shadow-lg bg-destructive/90 hover:bg-destructive text-destructive-foreground border-destructive/50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span className="flex items-center gap-2">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 10a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z" />
                  </svg>
                  Finalizar Sesión
                </span>
              </button>
            )}

            {/* Chat toggle button - Only show when session is active or paused */}
            {sessionId && (sessionStatus === 'active' || sessionStatus === 'paused') && (
              <button
                onClick={() => setShowChat(!showChat)}
                disabled={isProcessing}
                className={`backdrop-blur-sm px-6 py-3 rounded-lg border font-medium transition-all duration-300 shadow-lg ${
                  showChat
                    ? 'bg-cyan-500/90 hover:bg-cyan-500 text-white border-cyan-500/50'
                    : 'bg-card/90 hover:bg-card text-foreground border-border'
                }`}
              >
                <span className="flex items-center gap-2">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                  </svg>
                  Chat
                  {chatHistory.length > 0 && (
                    <span className="ml-1 px-2 py-0.5 text-xs rounded-full bg-white/20">
                      {chatHistory.length}
                    </span>
                  )}
                </span>
              </button>
            )}
          </div>

          {/* Chat Panel */}
          {showChat && sessionId && (
            <div className="absolute bottom-24 right-8 z-20 w-96 max-h-[32rem] bg-card/95 backdrop-blur-md rounded-lg border border-border shadow-2xl flex flex-col">
              <div className="p-4 border-b border-border flex items-center justify-between">
                <h3 className="font-semibold text-foreground flex items-center gap-2">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
                  </svg>
                  Chat con IA
                </h3>
                <button
                  onClick={() => setShowChat(false)}
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              
              <div className="flex-1 overflow-y-auto p-4 space-y-4 max-h-80">
                {chatHistory.length === 0 ? (
                  <p className="text-muted-foreground text-sm text-center py-8">
                    Hazle preguntas a la IA sobre la transcripción
                  </p>
                ) : (
                  chatHistory.map((msg, idx) => (
                    <div key={idx} className="space-y-3">
                      {/* Mensaje del usuario */}
                      <div className="flex justify-end">
                        <div className="bg-primary text-primary-foreground rounded-lg px-4 py-2 max-w-[75%] shadow-sm">
                          <p className="text-xs font-medium mb-1 opacity-70">Tú</p>
                          <p className="text-sm leading-relaxed">{msg.user}</p>
                        </div>
                      </div>
                      {/* Mensaje de la IA */}
                      <div className="flex justify-start">
                        <div className="bg-card border border-border rounded-lg px-4 py-2 max-w-[75%] shadow-sm">
                          <p className="text-xs font-medium mb-1 text-cyan-500">IA</p>
                          <p className="text-sm text-foreground leading-relaxed">{msg.ai}</p>
                        </div>
                      </div>
                    </div>
                  ))
                )}
                {isChatLoading && (
                  <div className="flex justify-start">
                    <div className="bg-card border border-border rounded-lg px-4 py-3 shadow-sm">
                      <div className="flex gap-1.5">
                        <div className="w-2 h-2 bg-cyan-500 rounded-full animate-bounce"></div>
                        <div className="w-2 h-2 bg-cyan-500 rounded-full animate-bounce" style={{ animationDelay: '0.15s' }}></div>
                        <div className="w-2 h-2 bg-cyan-500 rounded-full animate-bounce" style={{ animationDelay: '0.3s' }}></div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <form onSubmit={handleChatSubmit} className="p-4 border-t border-border">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Escribe tu pregunta..."
                    disabled={isChatLoading}
                    className="flex-1 px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-50"
                  />
                  <button
                    type="submit"
                    disabled={!chatInput.trim() || isChatLoading}
                    className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                    </svg>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Live Partial Transcription Display */}
          {(isMicrophoneActive || transcription.finalTranscripts.length > 0 || transcription.partialTranscript) && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-10 w-2/3 max-w-3xl">
              <div className="bg-card/90 backdrop-blur-md rounded-lg border border-border p-5 shadow-xl">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    {isMicrophoneActive && (
                      <div className="w-3 h-3 rounded-full bg-cyan-500 animate-pulse"></div>
                    )}
                    <h3 className="text-base font-semibold text-foreground">Transcripción en Vivo</h3>
                  </div>
                  {transcription.finalTranscripts.length > 0 && (
                    <button
                      onClick={() => setShowModal(true)}
                      className="px-4 py-2 bg-primary/80 hover:bg-primary text-primary-foreground text-sm rounded-md transition-colors"
                    >
                      Ver Transcripción Completa
                    </button>
                  )}
                </div>
                <div className="text-sm text-foreground min-h-[60px]">
                  {transcription.partialTranscript ? (
                    <p className="text-cyan-400 italic opacity-90 leading-relaxed">
                      {transcription.partialTranscript}
                    </p>
                  ) : (
                    <p className="text-muted-foreground italic">
                      {isMicrophoneActive ? 'Escuchando...' : transcription.finalTranscripts.length > 0 ? 'Pausa - Presiona "Ver Transcripción Completa" para revisar' : 'Inicia el micrófono para comenzar la transcripción'}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Modal for Final Transcriptions */}
          {showModal && (
            <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
              <div className="bg-card w-11/12 max-w-4xl max-h-[80vh] rounded-lg border border-border shadow-2xl overflow-hidden">
                <div className="flex items-center justify-between p-6 border-b border-border">
                  <h2 className="text-2xl font-bold text-foreground">Transcripción Completa</h2>
                  <button
                    onClick={() => setShowModal(false)}
                    className="text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
                <div className="p-6 overflow-y-auto max-h-[calc(80vh-120px)]">
                  {transcription.finalTranscripts.length > 0 ? (
                    <div className="space-y-4">
                      {transcription.finalTranscripts.map((entry, index) => (
                        <div key={index} className="bg-muted/50 rounded-lg p-4 border border-border">
                          <div className="flex items-center gap-2 mb-2">
                            <div className="w-2 h-2 rounded-full bg-cyan-500"></div>
                            <span className="text-xs font-semibold text-muted-foreground uppercase">{entry.speaker}</span>
                          </div>
                          <p className="text-foreground leading-relaxed">{entry.text}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-muted-foreground text-center py-12">No hay transcripciones aún</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
